import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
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
import { PaymentStatus } from '../src/payments/enums';
import { EsewaGatewayService } from '../src/payments/gateways/esewa-gateway.service';
import { KhaltiGatewayService } from '../src/payments/gateways/khalti-gateway.service';
import { truncateTestDataStandalone } from './utils/db-cleanup';

/**
 * Phase 4: checkout, gateway callbacks, renewal math, admin payment
 * routes. The real eSewa/Khalti HTTP calls are never made in this
 * suite — EsewaGatewayService.verifyTransaction and
 * KhaltiGatewayService.{initiate,verifyTransaction} are mocked with
 * jest.spyOn per test, restored in afterEach.
 */
describe('Phase 4: Payments (e2e)', () => {
  let app: INestApplication<App>;
  let dataSource: DataSource;
  let jwtService: JwtService;
  let jwtConfig: ConfigType<typeof jwtConfiguration>;
  let esewaGateway: EsewaGatewayService;
  let khaltiGateway: KhaltiGatewayService;

  let freePlan: Plan;
  let proPlan: Plan;

  const createdUserIds: string[] = [];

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
  });

  afterEach(() => {
    jest.restoreAllMocks();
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
      verified: false,
      gatewayStatus: 'PENDING',
      gatewayTxnId: null,
      raw: { status: 'PENDING' },
    });

    const callbackRes = await request(app.getHttpServer()).get(
      `/payments/callback/esewa?orderId=${orderId}`,
    );
    expect(callbackRes.status).toBe(302);
    expect(callbackRes.headers.location).toContain('/billing/failure');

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

  it('a renewal extends the subscription from its current expiresAt, not from today', async () => {
    const originalExpiry = new Date(Date.now() + 10 * 24 * 60 * 60 * 1000);
    const { token, subscription } =
      await createUserWithSubscription(originalExpiry);

    jest.spyOn(khaltiGateway, 'initiate').mockResolvedValue({
      paymentUrl: 'https://mock.khalti.test/pay',
      pidx: 'mock-pidx-renewal',
      raw: {},
    });

    const checkoutRes = await request(app.getHttpServer())
      .post('/subscription/checkout')
      .set('Authorization', `Bearer ${token}`)
      .send({ planId: proPlan.id, billingCycle: 'monthly', gateway: 'KHALTI' })
      .expect(201);
    const { orderId } = checkoutRes.body as { orderId: string };

    jest.spyOn(khaltiGateway, 'verifyTransaction').mockResolvedValue({
      verified: true,
      gatewayStatus: 'Completed',
      raw: { status: 'Completed', total_amount: 249900 },
    });

    await request(app.getHttpServer())
      .get(`/payments/callback/khalti?orderId=${orderId}`)
      .expect(302);

    const renewed = await dataSource
      .getRepository(Subscription)
      .findOneOrFail({ where: { id: subscription.id } });

    const expectedExpiry = new Date(originalExpiry);
    expectedExpiry.setMonth(expectedExpiry.getMonth() + 1);

    expect(renewed.planId).toBe(proPlan.id);
    expect(renewed.status).toBe(SubscriptionStatus.ACTIVE);
    // Within a second of tolerance for the DB round trip.
    expect(
      Math.abs(renewed.expiresAt.getTime() - expectedExpiry.getTime()),
    ).toBeLessThan(1000);
  });

  it('a duplicate callback for an already-completed payment does not extend the subscription a second time', async () => {
    const originalExpiry = farFuture();
    const { token, subscription } =
      await createUserWithSubscription(originalExpiry);

    const checkoutRes = await request(app.getHttpServer())
      .post('/subscription/checkout')
      .set('Authorization', `Bearer ${token}`)
      .send({ planId: proPlan.id, billingCycle: 'monthly', gateway: 'ESEWA' })
      .expect(201);
    const { orderId } = checkoutRes.body as { orderId: string };

    const verifySpy = jest
      .spyOn(esewaGateway, 'verifyTransaction')
      .mockResolvedValue({
        verified: true,
        gatewayStatus: 'COMPLETE',
        gatewayTxnId: 'ref-123',
        raw: { status: 'COMPLETE', transaction_uuid: orderId },
      });

    await request(app.getHttpServer())
      .get(`/payments/callback/esewa?orderId=${orderId}`)
      .expect(302);

    const afterFirst = await dataSource
      .getRepository(Subscription)
      .findOneOrFail({ where: { id: subscription.id } });

    // Second callback for the same orderId — must be a no-op: the
    // payment is already COMPLETED, so handleCallback short-circuits
    // before ever calling the gateway's verify API again.
    await request(app.getHttpServer())
      .get(`/payments/callback/esewa?orderId=${orderId}`)
      .expect(302);

    const afterSecond = await dataSource
      .getRepository(Subscription)
      .findOneOrFail({ where: { id: subscription.id } });

    expect(afterSecond.expiresAt.getTime()).toBe(
      afterFirst.expiresAt.getTime(),
    );
    expect(verifySpy).toHaveBeenCalledTimes(1);
  });

  it('a tenant access token cannot reach the admin payments routes', async () => {
    const { token } = await createUserWithSubscription(farFuture());

    const res = await request(app.getHttpServer())
      .get('/api/admin/v1/payments')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(401);
  });
});
