import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { ConfigType } from '@nestjs/config';
import { DataSource } from 'typeorm';
import request from 'supertest';
import { App } from 'supertest/types';
import * as bcrypt from 'bcrypt';
import { AppModule } from '../src/app.module';
import jwtConfiguration from '../src/config/jwt.config';
import { User } from '../src/auth/entities/auth.entity';
import { RegistrationStatus } from '../src/auth/enums';
import { Plan } from '../src/plans/entities/plan.entity';
import {
  PlanType,
  BillingCycle,
  SubscriptionStatus,
} from '../src/subscription/enums';
import { Subscription } from '../src/subscription/entities/subscription.entity';
import { Payment } from '../src/payments/entities/payment.entity';
import { PaymentGateway, PaymentStatus } from '../src/payments/enums';
import { truncateTestDataStandalone } from './utils/db-cleanup';

/**
 * backend-gaps.md #33, remainder: payment history (gap already
 * confirmed real for checkout/check-status) and the no-payment-needed
 * scheduled-downgrade entry point. The PAYMENT-driven downgrade
 * classification (checkout with a cheaper plan) is already covered in
 * test/phase4-payments.e2e-spec.ts — this file covers the new direct
 * POST /subscription/downgrade route instead.
 */
describe('Payment history + scheduled downgrade (e2e)', () => {
  let app: INestApplication<App>;
  let dataSource: DataSource;
  let jwtService: JwtService;
  let jwtConfig: ConfigType<typeof jwtConfiguration>;

  let freePlan: Plan;
  let proPlan: Plan;

  const createdUserIds: string[] = [];

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();

    dataSource = moduleFixture.get(DataSource);
    jwtService = moduleFixture.get(JwtService);
    jwtConfig = moduleFixture.get(jwtConfiguration.KEY);

    const planRepo = dataSource.getRepository(Plan);
    freePlan =
      (await planRepo.findOne({ where: { type: PlanType.FREE } })) ??
      (await planRepo.save(
        planRepo.create({
          type: PlanType.FREE,
          name: 'Free',
          priceMonthly: 0,
          priceYearly: 0,
        }),
      ));
    proPlan =
      (await planRepo.findOne({ where: { type: PlanType.PRO } })) ??
      (await planRepo.save(
        planRepo.create({
          type: PlanType.PRO,
          name: 'Pro',
          priceMonthly: 2499,
          priceYearly: 24999,
        }),
      ));
  });

  afterAll(async () => {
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

  const farFuture = () => new Date(Date.now() + 300 * 24 * 60 * 60 * 1000);

  async function createUserWithSubscription(
    planId: string = proPlan.id,
    expiresAt: Date = farFuture(),
  ): Promise<{ id: string; token: string; subscription: Subscription }> {
    const user = await dataSource.getRepository(User).save(
      dataSource.getRepository(User).create({
        email: `downgrade-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`,
        fullName: 'Downgrade Test User',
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
        status: SubscriptionStatus.ACTIVE,
        startsAt: new Date(),
        expiresAt,
      }),
    );

    return { id: user.id, token: await mintAccessToken(user.id), subscription };
  }

  // ── Payment history ───────────────────────────────────────────────

  it("GET /subscription/payments lists only the caller's own payments, newest first, with planName", async () => {
    const {
      id: userId,
      token,
      subscription,
    } = await createUserWithSubscription();
    const { id: otherId } = await createUserWithSubscription();

    const paymentRepo = dataSource.getRepository(Payment);
    const older = await paymentRepo.save(
      paymentRepo.create({
        accountId: userId,
        subscriptionId: subscription.id,
        planId: proPlan.id,
        billingCycle: BillingCycle.MONTHLY,
        gateway: PaymentGateway.ESEWA,
        orderId: `order-older-${Date.now()}`,
        amount: 2499,
        status: PaymentStatus.COMPLETED,
        verifiedAt: new Date(Date.now() - 60_000),
      }),
    );
    await new Promise((resolve) => setTimeout(resolve, 5));
    const newer = await paymentRepo.save(
      paymentRepo.create({
        accountId: userId,
        subscriptionId: subscription.id,
        planId: proPlan.id,
        billingCycle: BillingCycle.MONTHLY,
        gateway: PaymentGateway.KHALTI,
        orderId: `order-newer-${Date.now()}`,
        amount: 2499,
        status: PaymentStatus.COMPLETED,
        verifiedAt: new Date(),
      }),
    );
    // Someone else's payment must never leak into this list.
    await paymentRepo.save(
      paymentRepo.create({
        accountId: otherId,
        subscriptionId: subscription.id,
        planId: proPlan.id,
        billingCycle: BillingCycle.MONTHLY,
        gateway: PaymentGateway.ESEWA,
        orderId: `order-other-${Date.now()}`,
        amount: 2499,
        status: PaymentStatus.COMPLETED,
      }),
    );

    const res = await request(app.getHttpServer())
      .get('/subscription/payments')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    const body = res.body as {
      data: Array<{ id: string; planName: string; status: string }>;
      meta: { total: number };
    };
    expect(body.data.map((p) => p.id)).toEqual([newer.id, older.id]);
    expect(body.data[0].planName).toBe('Pro');
    expect(body.meta.total).toBe(2);
  });

  it("GET /subscription/payments/:id 404s for a payment that isn't the caller's own", async () => {
    const { token, subscription } = await createUserWithSubscription();
    const { id: otherId } = await createUserWithSubscription();

    const payment = await dataSource.getRepository(Payment).save(
      dataSource.getRepository(Payment).create({
        accountId: otherId,
        subscriptionId: subscription.id,
        planId: proPlan.id,
        billingCycle: BillingCycle.MONTHLY,
        gateway: PaymentGateway.ESEWA,
        orderId: `order-notmine-${Date.now()}`,
        amount: 2499,
        status: PaymentStatus.COMPLETED,
      }),
    );

    await request(app.getHttpServer())
      .get(`/subscription/payments/${payment.id}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(404);
  });

  // ── Scheduled downgrade ──────────────────────────────────────────

  it('POST /subscription/downgrade schedules a downgrade without charging, and GET /me reflects it', async () => {
    const { token, subscription } = await createUserWithSubscription(
      proPlan.id,
    );

    const res = await request(app.getHttpServer())
      .post('/subscription/downgrade')
      .set('Authorization', `Bearer ${token}`)
      .send({ planId: freePlan.id, billingCycle: 'monthly' })
      .expect(201);

    const body = res.body as {
      scheduledDowngrade: { planId: string; effectiveAt: string };
    };
    expect(body.scheduledDowngrade.planId).toBe(freePlan.id);
    expect(new Date(body.scheduledDowngrade.effectiveAt).getTime()).toBe(
      subscription.expiresAt.getTime(),
    );

    const reread = await dataSource
      .getRepository(Subscription)
      .findOneOrFail({ where: { id: subscription.id } });
    expect(reread.pendingPlanId).toBe(freePlan.id);
    // The current plan is untouched — a downgrade never takes effect early.
    expect(reread.planId).toBe(proPlan.id);

    const meRes = await request(app.getHttpServer())
      .get('/subscription/me')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    const me = meRes.body as {
      scheduledDowngrade: { planName: string } | null;
    };
    expect(me.scheduledDowngrade?.planName).toBe('Free');
  });

  it('POST /subscription/downgrade rejects a same-or-pricier target plan', async () => {
    const { token } = await createUserWithSubscription(freePlan.id);

    await request(app.getHttpServer())
      .post('/subscription/downgrade')
      .set('Authorization', `Bearer ${token}`)
      .send({ planId: proPlan.id, billingCycle: 'monthly' })
      .expect(400);
  });

  it('POST /subscription/downgrade/cancel undoes a scheduled downgrade', async () => {
    const { token, subscription } = await createUserWithSubscription(
      proPlan.id,
    );

    await request(app.getHttpServer())
      .post('/subscription/downgrade')
      .set('Authorization', `Bearer ${token}`)
      .send({ planId: freePlan.id, billingCycle: 'monthly' })
      .expect(201);

    await request(app.getHttpServer())
      .post('/subscription/downgrade/cancel')
      .set('Authorization', `Bearer ${token}`)
      .expect(201);

    const reread = await dataSource
      .getRepository(Subscription)
      .findOneOrFail({ where: { id: subscription.id } });
    expect(reread.pendingPlanId).toBeNull();
    expect(reread.pendingBillingCycle).toBeNull();

    // Cancelling again with nothing scheduled is rejected.
    await request(app.getHttpServer())
      .post('/subscription/downgrade/cancel')
      .set('Authorization', `Bearer ${token}`)
      .expect(400);
  });
});
