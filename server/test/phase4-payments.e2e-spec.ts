import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { ConfigType } from '@nestjs/config';
import { DataSource, EntityManager } from 'typeorm';
import request from 'supertest';
import { App } from 'supertest/types';
import * as bcrypt from 'bcrypt';
import { AppModule } from '../src/app.module';
import jwtConfiguration from '../src/config/jwt.config';
import adminJwtConfiguration from '../src/config/admin-jwt.config';
import { User } from '../src/auth/entities/auth.entity';
import { RegistrationStatus } from '../src/auth/enums';
import { Plan } from '../src/plans/entities/plan.entity';
import { PlanEntitlement } from '../src/plans/entities/plan-entitlement.entity';
import { ResourceType } from '../src/plans/enums';
import {
  PlanType,
  BillingCycle,
  SubscriptionStatus,
} from '../src/subscription/enums';
import { Subscription } from '../src/subscription/entities/subscription.entity';
import { Payment } from '../src/payments/entities/payment.entity';
import { PaymentStatus } from '../src/payments/enums';
import { EsewaGatewayService } from '../src/payments/gateways/esewa-gateway.service';
import { KhaltiGatewayService } from '../src/payments/gateways/khalti-gateway.service';
import { PlatformAdmin } from '../src/admin-auth/entities/platform-admin.entity';
import { AdminRole } from '../src/admin-rbac/entities/admin-role.entity';
import { AdminRoleName } from '../src/admin-rbac/enums';
import { truncateTestDataStandalone } from './utils/db-cleanup';

/**
 * Phase 4: checkout, gateway callbacks, renewal/upgrade/downgrade math,
 * concurrency, reconciliation, refunds, admin payment routes. The real
 * eSewa/Khalti HTTP calls are never made in this suite —
 * EsewaGatewayService.verifyTransaction and
 * KhaltiGatewayService.{initiate,verifyTransaction} are mocked with
 * jest.spyOn per test, restored in afterEach.
 */
describe('Phase 4: Payments (e2e)', () => {
  let app: INestApplication<App>;
  let dataSource: DataSource;
  let jwtService: JwtService;
  let jwtConfig: ConfigType<typeof jwtConfiguration>;
  let adminJwtConfig: ConfigType<typeof adminJwtConfiguration>;
  let esewaGateway: EsewaGatewayService;
  let khaltiGateway: KhaltiGatewayService;

  let freePlan: Plan;
  let proPlan: Plan;
  let billingAdminRoleId: string;

  const createdUserIds: string[] = [];
  const createdAdminIds: string[] = [];

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
        transformOptions: { enableImplicitConversion: true },
      }),
    );
    await app.init();

    dataSource = moduleFixture.get(DataSource);
    jwtService = moduleFixture.get(JwtService);
    jwtConfig = moduleFixture.get(jwtConfiguration.KEY);
    adminJwtConfig = moduleFixture.get(adminJwtConfiguration.KEY);
    esewaGateway = moduleFixture.get(EsewaGatewayService);
    khaltiGateway = moduleFixture.get(KhaltiGatewayService);

    const planRepo = dataSource.getRepository(Plan);
    freePlan = await planRepo.save(
      planRepo.create({
        type: PlanType.FREE,
        name: 'Free',
        priceMonthly: 0,
        priceYearly: 0,
      }),
    );
    proPlan = await planRepo.save(
      planRepo.create({
        type: PlanType.PRO,
        name: 'Pro',
        priceMonthly: 2499,
        priceYearly: 24999,
      }),
    );

    // Distinct BUSINESS limits on each plan — used by the downgrade
    // test to prove the pending plan's (lower) limit actually applies
    // once the current period ends, via EntitlementService's live
    // getEffectivePlan computation.
    const entitlementRepo = dataSource.getRepository(PlanEntitlement);
    await entitlementRepo.save(
      entitlementRepo.create({
        planId: freePlan.id,
        resource: ResourceType.BUSINESS,
        limit: 1,
      }),
    );
    await entitlementRepo.save(
      entitlementRepo.create({
        planId: proPlan.id,
        resource: ResourceType.BUSINESS,
        limit: 3,
      }),
    );

    const roleRepo = dataSource.getRepository(AdminRole);
    let billingRole = await roleRepo.findOne({
      where: { name: AdminRoleName.BILLING },
    });
    if (!billingRole) {
      billingRole = await roleRepo.save(
        roleRepo.create({ name: AdminRoleName.BILLING }),
      );
    }
    billingAdminRoleId = billingRole.id;
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  afterAll(async () => {
    if (createdAdminIds.length) {
      await dataSource
        .getRepository(PlatformAdmin)
        .delete(createdAdminIds)
        .catch(() => undefined);
    }
    if (createdUserIds.length) {
      await dataSource
        .getRepository(User)
        .delete(createdUserIds)
        .catch(() => undefined);
    }
    await app.close();
    await truncateTestDataStandalone();
  });

  async function mintAccessToken(userId: string): Promise<string> {
    return jwtService.signAsync(
      { sub: userId, iss: 'hisabkitab-api', aud: 'hisabkitab-client' },
      {
        secret: jwtConfig.accessSecret,
        expiresIn: jwtConfig.accessExpiresIn,
        algorithm: 'HS256',
      },
    );
  }

  async function createBillingAdminToken(): Promise<string> {
    const adminRepo = dataSource.getRepository(PlatformAdmin);
    const admin = await adminRepo.save(
      adminRepo.create({
        email: `phase4-billing-admin-${Date.now()}-${Math.random().toString(36).slice(2)}@hisabkitab.local`,
        passwordHash: await bcrypt.hash('irrelevant-not-used', 10),
        fullName: 'Phase 4 Billing Admin',
        roleId: billingAdminRoleId,
        mfaEnabled: false,
        isActive: true,
      }),
    );
    createdAdminIds.push(admin.id);

    return jwtService.signAsync(
      {
        sub: admin.id,
        email: admin.email,
        roleId: admin.roleId,
        stage: 'authenticated',
      },
      {
        secret: adminJwtConfig.accessSecret,
        expiresIn: '15m',
        audience: adminJwtConfig.audience,
        issuer: adminJwtConfig.issuer,
        algorithm: 'HS256',
      },
    );
  }

  async function createUserWithSubscription(
    expiresAt: Date,
    planId: string = freePlan.id,
    status: SubscriptionStatus = SubscriptionStatus.ACTIVE,
  ): Promise<{ id: string; token: string; subscription: Subscription }> {
    const userRepo = dataSource.getRepository(User);
    const user = await userRepo.save(
      userRepo.create({
        email: `phase4-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`,
        fullName: 'Phase 4 Test User',
        passwordHash: await bcrypt.hash('Test1234!', 10),
        isVerified: true,
        isActive: true,
        registrationStatus: RegistrationStatus.COMPLETED,
      }),
    );
    createdUserIds.push(user.id);

    const subscription = await dataSource.getRepository(Subscription).save(
      dataSource.getRepository(Subscription).create({
        accountId: user.id,
        planId,
        billingCycle: BillingCycle.MONTHLY,
        status,
        startsAt: new Date(),
        expiresAt,
      }),
    );

    const token = await mintAccessToken(user.id);
    return { id: user.id, token, subscription };
  }

  const farFuture = () => new Date(Date.now() + 300 * 24 * 60 * 60 * 1000);

  it('rejects any attempt to smuggle an amount into the checkout request body', async () => {
    const { token } = await createUserWithSubscription(farFuture());

    const res = await request(app.getHttpServer())
      .post('/subscription/checkout')
      .set('Authorization', `Bearer ${token}`)
      .send({
        planId: proPlan.id,
        billingCycle: 'monthly',
        gateway: 'ESEWA',
        amount: 1,
      });

    expect(res.status).toBe(400);
  });

  it("computes the checkout amount from the plans table, never from the client (there's no amount field to even send)", async () => {
    const { token } = await createUserWithSubscription(farFuture());

    const res = await request(app.getHttpServer())
      .post('/subscription/checkout')
      .set('Authorization', `Bearer ${token}`)
      .send({ planId: proPlan.id, billingCycle: 'monthly', gateway: 'ESEWA' })
      .expect(201);

    const body = res.body as { orderId: string; amount: number };
    expect(body.amount).toBe(2499);

    const payment = await dataSource
      .getRepository(Payment)
      .findOneOrFail({ where: { orderId: body.orderId } });
    expect(Number(payment.amount)).toBe(2499);
    expect(payment.status).toBe(PaymentStatus.PENDING);
  });

  it('rejects an unverified callback — payment stays FAILED, subscription is not touched', async () => {
    const { token, subscription } =
      await createUserWithSubscription(farFuture());

    const checkoutRes = await request(app.getHttpServer())
      .post('/subscription/checkout')
      .set('Authorization', `Bearer ${token}`)
      .send({ planId: proPlan.id, billingCycle: 'monthly', gateway: 'ESEWA' })
      .expect(201);
    const { orderId } = checkoutRes.body as { orderId: string };

    jest.spyOn(esewaGateway, 'verifyTransaction').mockResolvedValue({
      state: 'failed',
      gatewayTxnId: null,
      raw: { status: 'CANCELED' },
    });

    const callbackRes = await request(app.getHttpServer()).get(
      `/payments/callback/esewa?orderId=${orderId}`,
    );
    expect(callbackRes.status).toBe(302);
    expect(callbackRes.headers.location).toContain('/billing/failed');
    expect(callbackRes.headers.location).toContain('reason=not_verified');

    const payment = await dataSource
      .getRepository(Payment)
      .findOneOrFail({ where: { orderId } });
    expect(payment.status).toBe(PaymentStatus.FAILED);

    const unchangedSub = await dataSource
      .getRepository(Subscription)
      .findOneOrFail({ where: { id: subscription.id } });
    expect(unchangedSub.planId).toBe(freePlan.id);
    expect(unchangedSub.expiresAt.getTime()).toBe(
      subscription.expiresAt.getTime(),
    );
  });

  it("a gateway reporting 'still pending' leaves the payment untouched for a later retry (not terminally FAILED)", async () => {
    const { token } = await createUserWithSubscription(farFuture());

    const checkoutRes = await request(app.getHttpServer())
      .post('/subscription/checkout')
      .set('Authorization', `Bearer ${token}`)
      .send({ planId: proPlan.id, billingCycle: 'monthly', gateway: 'ESEWA' })
      .expect(201);
    const { orderId } = checkoutRes.body as { orderId: string };

    jest.spyOn(esewaGateway, 'verifyTransaction').mockResolvedValue({
      state: 'pending',
      gatewayTxnId: null,
      raw: { status: 'PENDING' },
    });

    const callbackRes = await request(app.getHttpServer()).get(
      `/payments/callback/esewa?orderId=${orderId}`,
    );
    expect(callbackRes.headers.location).toContain('reason=still_pending');

    const payment = await dataSource
      .getRepository(Payment)
      .findOneOrFail({ where: { orderId } });
    // Still PENDING — not flipped to FAILED on one inconclusive check.
    expect(payment.status).toBe(PaymentStatus.PENDING);
  });

  it('a same-plan renewal extends the subscription from its current expiresAt, not from today', async () => {
    const originalExpiry = new Date(Date.now() + 10 * 24 * 60 * 60 * 1000);
    const { token, subscription } = await createUserWithSubscription(
      originalExpiry,
      proPlan.id,
      SubscriptionStatus.ACTIVE,
    );

    const checkoutRes = await request(app.getHttpServer())
      .post('/subscription/checkout')
      .set('Authorization', `Bearer ${token}`)
      .send({ planId: proPlan.id, billingCycle: 'monthly', gateway: 'ESEWA' })
      .expect(201);
    const { orderId } = checkoutRes.body as {
      orderId: string;
      warning?: string;
    };
    expect((checkoutRes.body as { warning?: string }).warning).toBeUndefined();

    jest.spyOn(esewaGateway, 'verifyTransaction').mockResolvedValue({
      state: 'completed',
      gatewayTxnId: 'ref-renewal',
      raw: { status: 'COMPLETE' },
    });

    await request(app.getHttpServer())
      .get(`/payments/callback/esewa?orderId=${orderId}`)
      .expect(302);

    const renewed = await dataSource
      .getRepository(Subscription)
      .findOneOrFail({ where: { id: subscription.id } });

    const expectedExpiry = new Date(originalExpiry);
    expectedExpiry.setMonth(expectedExpiry.getMonth() + 1);

    expect(renewed.planId).toBe(proPlan.id);
    expect(
      Math.abs(renewed.expiresAt.getTime() - expectedExpiry.getTime()),
    ).toBeLessThan(1000);
  });

  it('an upgrade starts immediately from now — remaining days on the old plan are not carried over — and the checkout response warns about it', async () => {
    const originalExpiry = farFuture(); // plenty of time left on Free
    const { token, subscription } =
      await createUserWithSubscription(originalExpiry);

    jest.spyOn(khaltiGateway, 'initiate').mockResolvedValue({
      paymentUrl: 'https://mock.khalti.test/pay',
      pidx: 'mock-pidx-upgrade',
      raw: {},
    });

    const checkoutRes = await request(app.getHttpServer())
      .post('/subscription/checkout')
      .set('Authorization', `Bearer ${token}`)
      .send({ planId: proPlan.id, billingCycle: 'monthly', gateway: 'KHALTI' })
      .expect(201);
    const { orderId, warning } = checkoutRes.body as {
      orderId: string;
      warning?: string;
    };
    expect(warning).toContain('starts immediately');

    jest.spyOn(khaltiGateway, 'verifyTransaction').mockResolvedValue({
      state: 'completed',
      raw: { status: 'Completed', total_amount: 249900 },
    });

    await request(app.getHttpServer())
      .get(`/payments/callback/khalti?orderId=${orderId}`)
      .expect(302);

    const upgraded = await dataSource
      .getRepository(Subscription)
      .findOneOrFail({ where: { id: subscription.id } });

    const expectedExpiry = new Date();
    expectedExpiry.setMonth(expectedExpiry.getMonth() + 1);

    expect(upgraded.planId).toBe(proPlan.id);
    expect(upgraded.status).toBe(SubscriptionStatus.ACTIVE);
    // Computed from NOW, nowhere near originalExpiry (300 days out).
    expect(
      Math.abs(upgraded.expiresAt.getTime() - expectedExpiry.getTime()),
    ).toBeLessThan(5000);
  });

  it('a downgrade is scheduled (pendingPlanId), never applied immediately, and takes effect once the current period ends', async () => {
    const originalExpiry = farFuture();
    const { token, id: accountId } = await createUserWithSubscription(
      originalExpiry,
      proPlan.id,
      SubscriptionStatus.ACTIVE,
    );

    const checkoutRes = await request(app.getHttpServer())
      .post('/subscription/checkout')
      .set('Authorization', `Bearer ${token}`)
      .send({ planId: freePlan.id, billingCycle: 'monthly', gateway: 'ESEWA' })
      .expect(201);
    const { orderId, warning } = checkoutRes.body as {
      orderId: string;
      warning?: string;
    };
    expect(warning).toContain('end of your current billing period');

    jest.spyOn(esewaGateway, 'verifyTransaction').mockResolvedValue({
      state: 'completed',
      gatewayTxnId: 'ref-downgrade',
      raw: { status: 'COMPLETE' },
    });

    await request(app.getHttpServer())
      .get(`/payments/callback/esewa?orderId=${orderId}`)
      .expect(302);

    const subRepo = dataSource.getRepository(Subscription);
    const afterPayment = await subRepo.findOneOrFail({
      where: { accountId },
    });
    // Not applied immediately — still on Pro, still the original expiry.
    expect(afterPayment.planId).toBe(proPlan.id);
    expect(afterPayment.expiresAt.getTime()).toBe(originalExpiry.getTime());
    expect(afterPayment.pendingPlanId).toBe(freePlan.id);

    // Businesses 2 and 3 should succeed now (Pro's limit is 3).
    await request(app.getHttpServer())
      .post('/businesses')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Business 1' })
      .expect(201);
    await request(app.getHttpServer())
      .post('/businesses')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Business 2' })
      .expect(201);

    // Simulate the current period actually ending.
    await subRepo.update(
      { accountId },
      { expiresAt: new Date(Date.now() - 1000) },
    );

    // The pending (Free) plan's BUSINESS limit is 1 — already past it
    // with 2 businesses, so the live getEffectivePlan fallback (which
    // now resolves to the pending plan, not a Free-by-expiry fallback)
    // must reject a third.
    const afterExpiry = await request(app.getHttpServer())
      .post('/businesses')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Business 3' });
    expect(afterExpiry.status).toBe(403);
    expect((afterExpiry.body as { code: string }).code).toBe(
      'PLAN_LIMIT_REACHED',
    );
  });

  it('two concurrent callbacks for the same payment extend the subscription exactly once', async () => {
    const originalExpiry = farFuture();
    const { token, subscription } =
      await createUserWithSubscription(originalExpiry);

    const checkoutRes = await request(app.getHttpServer())
      .post('/subscription/checkout')
      .set('Authorization', `Bearer ${token}`)
      .send({ planId: proPlan.id, billingCycle: 'monthly', gateway: 'ESEWA' })
      .expect(201);
    const { orderId } = checkoutRes.body as { orderId: string };

    // A small delay inside the mock forces both concurrent callbacks to
    // reach verifyTransaction before either reaches the DB transaction
    // — without it, Node's event loop could accidentally serialize
    // them in a way that wouldn't actually exercise the row lock.
    jest.spyOn(esewaGateway, 'verifyTransaction').mockImplementation(
      () =>
        new Promise((resolve) =>
          setTimeout(
            () =>
              resolve({
                state: 'completed',
                gatewayTxnId: 'ref-concurrent',
                raw: { status: 'COMPLETE' },
              }),
            50,
          ),
        ),
    );

    const [first, second] = await Promise.all([
      request(app.getHttpServer()).get(
        `/payments/callback/esewa?orderId=${orderId}`,
      ),
      request(app.getHttpServer()).get(
        `/payments/callback/esewa?orderId=${orderId}`,
      ),
    ]);

    expect(first.headers.location).toContain('/billing/success');
    expect(second.headers.location).toContain('/billing/success');

    const renewed = await dataSource
      .getRepository(Subscription)
      .findOneOrFail({ where: { id: subscription.id } });

    const expectedExpiry = new Date();
    expectedExpiry.setMonth(expectedExpiry.getMonth() + 1);
    // Extended exactly once — if the lock failed and both callbacks
    // extended it, this would be ~2 months out instead.
    expect(
      Math.abs(renewed.expiresAt.getTime() - expectedExpiry.getTime()),
    ).toBeLessThan(5000);
  });

  it('a late callback for a locally-EXPIRED payment is still honored if the gateway confirms it completed', async () => {
    const { token, subscription } =
      await createUserWithSubscription(farFuture());

    const checkoutRes = await request(app.getHttpServer())
      .post('/subscription/checkout')
      .set('Authorization', `Bearer ${token}`)
      .send({ planId: proPlan.id, billingCycle: 'monthly', gateway: 'ESEWA' })
      .expect(201);
    const { orderId } = checkoutRes.body as { orderId: string };

    // Simulate our own 1-hour local expiry having already fired.
    await dataSource
      .getRepository(Payment)
      .update({ orderId }, { status: PaymentStatus.EXPIRED });

    jest.spyOn(esewaGateway, 'verifyTransaction').mockResolvedValue({
      state: 'completed',
      gatewayTxnId: 'ref-late',
      raw: { status: 'COMPLETE' },
    });

    const callbackRes = await request(app.getHttpServer()).get(
      `/payments/callback/esewa?orderId=${orderId}`,
    );
    expect(callbackRes.headers.location).toContain('/billing/success');

    const payment = await dataSource
      .getRepository(Payment)
      .findOneOrFail({ where: { orderId } });
    expect(payment.status).toBe(PaymentStatus.COMPLETED);

    const renewed = await dataSource
      .getRepository(Subscription)
      .findOneOrFail({ where: { id: subscription.id } });
    expect(renewed.planId).toBe(proPlan.id);
  });

  it("the owner-only reconciliation endpoint re-verifies a PENDING payment and is not reachable for someone else's payment", async () => {
    const { token } = await createUserWithSubscription(farFuture());
    const { token: otherToken } = await createUserWithSubscription(farFuture());

    const checkoutRes = await request(app.getHttpServer())
      .post('/subscription/checkout')
      .set('Authorization', `Bearer ${token}`)
      .send({ planId: proPlan.id, billingCycle: 'monthly', gateway: 'ESEWA' })
      .expect(201);
    const { paymentId } = checkoutRes.body as { paymentId: string };

    await request(app.getHttpServer())
      .post(`/subscription/payments/${paymentId}/check-status`)
      .set('Authorization', `Bearer ${otherToken}`)
      .expect(404);

    jest.spyOn(esewaGateway, 'verifyTransaction').mockResolvedValue({
      state: 'completed',
      gatewayTxnId: 'ref-reconcile',
      raw: { status: 'COMPLETE' },
    });

    const res = await request(app.getHttpServer())
      .post(`/subscription/payments/${paymentId}/check-status`)
      .set('Authorization', `Bearer ${token}`)
      .expect(201);
    expect((res.body as { status: string; success: boolean }).status).toBe(
      PaymentStatus.COMPLETED,
    );
    expect((res.body as { success: boolean }).success).toBe(true);
  });

  it('a tenant access token cannot reach the admin payments routes', async () => {
    const { token } = await createUserWithSubscription(farFuture());

    const res = await request(app.getHttpServer())
      .get('/api/admin/v1/payments')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(401);
  });

  it('refunding a payment ends the subscription period immediately unless keepAccess is set', async () => {
    const adminToken = await createBillingAdminToken();

    // Case 1: default (no keepAccess) — ends the period.
    const { token, id: accountId1 } =
      await createUserWithSubscription(farFuture());
    const checkout1 = await request(app.getHttpServer())
      .post('/subscription/checkout')
      .set('Authorization', `Bearer ${token}`)
      .send({ planId: proPlan.id, billingCycle: 'monthly', gateway: 'ESEWA' })
      .expect(201);
    const { orderId: orderId1, paymentId: paymentId1 } = checkout1.body as {
      orderId: string;
      paymentId: string;
    };

    jest.spyOn(esewaGateway, 'verifyTransaction').mockResolvedValue({
      state: 'completed',
      gatewayTxnId: 'ref-refund-1',
      raw: { status: 'COMPLETE' },
    });
    await request(app.getHttpServer())
      .get(`/payments/callback/esewa?orderId=${orderId1}`)
      .expect(302);

    await request(app.getHttpServer())
      .post(`/api/admin/v1/payments/${paymentId1}/mark-refunded`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ reason: 'Customer requested refund' })
      .expect(201);

    const sub1 = await dataSource
      .getRepository(Subscription)
      .findOneOrFail({ where: { accountId: accountId1 } });
    expect(sub1.expiresAt.getTime()).toBeLessThanOrEqual(Date.now());

    const payment1 = await dataSource
      .getRepository(Payment)
      .findOneOrFail({ where: { id: paymentId1 } });
    expect(payment1.status).toBe(PaymentStatus.REFUNDED);
    expect(payment1.refundReason).toBe('Customer requested refund');

    // Case 2: keepAccess:true — subscription untouched.
    const originalExpiry2 = farFuture();
    const { token: token2, id: accountId2 } =
      await createUserWithSubscription(originalExpiry2);
    const checkout2 = await request(app.getHttpServer())
      .post('/subscription/checkout')
      .set('Authorization', `Bearer ${token2}`)
      .send({ planId: proPlan.id, billingCycle: 'monthly', gateway: 'ESEWA' })
      .expect(201);
    const { orderId: orderId2, paymentId: paymentId2 } = checkout2.body as {
      orderId: string;
      paymentId: string;
    };

    // gatewayTxnId is unique across payments — reusing case 1's value
    // here would collide and silently fail the transition.
    jest.spyOn(esewaGateway, 'verifyTransaction').mockResolvedValue({
      state: 'completed',
      gatewayTxnId: 'ref-refund-2',
      raw: { status: 'COMPLETE' },
    });

    await request(app.getHttpServer())
      .get(`/payments/callback/esewa?orderId=${orderId2}`)
      .expect(302);

    await request(app.getHttpServer())
      .post(`/api/admin/v1/payments/${paymentId2}/mark-refunded`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ reason: 'Goodwill refund, access retained', keepAccess: true })
      .expect(201);

    const sub2 = await dataSource
      .getRepository(Subscription)
      .findOneOrFail({ where: { accountId: accountId2 } });
    expect(sub2.expiresAt.getTime()).toBeGreaterThan(Date.now());
  });

  it('payment fix #1: the gateway HTTP call completes entirely BEFORE any DB transaction opens', async () => {
    const { token } = await createUserWithSubscription(farFuture());

    const checkoutRes = await request(app.getHttpServer())
      .post('/subscription/checkout')
      .set('Authorization', `Bearer ${token}`)
      .send({ planId: proPlan.id, billingCycle: 'monthly', gateway: 'ESEWA' })
      .expect(201);
    const { orderId } = checkoutRes.body as { orderId: string };

    const events: string[] = [];

    jest.spyOn(esewaGateway, 'verifyTransaction').mockImplementation(
      () =>
        new Promise((resolve) =>
          setTimeout(() => {
            events.push('gateway-call-resolved');
            resolve({
              state: 'completed',
              gatewayTxnId: 'ref-no-lock-during-http',
              raw: { status: 'COMPLETE' },
            });
          }, 100),
        ),
    );

    // Only the single-callback overload is used in production code
    // (dataSource.transaction(async (manager) => {...})) — typed to
    // exactly that shape so the spy doesn't need an `any` escape hatch.
    type TransactionCallback<T> = (manager: EntityManager) => Promise<T>;
    const realTransaction = dataSource.transaction.bind(dataSource) as <T>(
      fn: TransactionCallback<T>,
    ) => Promise<T>;
    const transactionSpy = jest
      .spyOn(dataSource, 'transaction')
      .mockImplementation(function (this: void, fn: unknown) {
        events.push('transaction-opened');
        return realTransaction(fn as TransactionCallback<unknown>);
      });

    await request(app.getHttpServer())
      .get(`/payments/callback/esewa?orderId=${orderId}`)
      .expect(302);

    transactionSpy.mockRestore();

    // The gateway call (with its artificial delay) must have fully
    // resolved before the transaction was ever opened — if the gateway
    // call were ever moved inside the transaction, "transaction-opened"
    // would appear first (or the gateway call wouldn't appear at all
    // before it).
    expect(events).toEqual(['gateway-call-resolved', 'transaction-opened']);
  });
});
