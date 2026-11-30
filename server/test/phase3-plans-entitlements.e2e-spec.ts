import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import request from 'supertest';
import { App } from 'supertest/types';
import * as bcrypt from 'bcrypt';
import { AppModule } from '../src/app.module';
import { User } from '../src/auth/entities/auth.entity';
import { RegistrationStatus } from '../src/auth/enums';
import { EmalOtp } from '../src/auth/entities/email-otp.entity';
import { Business } from '../src/businesses/entities/business.entity';
import { Plan } from '../src/plans/entities/plan.entity';
import { PlanEntitlement } from '../src/plans/entities/plan-entitlement.entity';
import {
  PlanType,
  BillingCycle,
  SubscriptionStatus,
} from '../src/subscription/enums';
import { Subscription } from '../src/subscription/entities/subscription.entity';
import { ResourceType } from '../src/plans/enums';
import { truncateTestDataStandalone } from './utils/db-cleanup';

/**
 * Phase 3: plans/entitlements/trial-on-signup. Seeds its own Plan +
 * PlanEntitlement rows directly (same convention every other e2e file
 * uses for its fixtures — e.g. admin-route-guards.e2e-spec.ts creating
 * its own AdminRole — rather than depending on `pnpm run seed:plans`
 * having been run against the test database first).
 */
describe('Plans, entitlements, and subscription trial (e2e)', () => {
  let app: INestApplication<App>;
  let dataSource: DataSource;

  const createdUserIds: string[] = [];
  const createdBusinessIds: string[] = [];
  let freePlan: Plan;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleFixture.createNestApplication();
    await app.init();
    dataSource = moduleFixture.get(DataSource);

    const planRepo = dataSource.getRepository(Plan);
    const entitlementRepo = dataSource.getRepository(PlanEntitlement);

    for (const type of Object.values(PlanType)) {
      let plan = await planRepo.findOne({ where: { type } });
      if (!plan) {
        plan = await planRepo.save(
          planRepo.create({
            type,
            name: type,
            priceMonthly: 0,
            priceYearly: 0,
          }),
        );
      }
      if (type === PlanType.FREE) freePlan = plan;

      // Deliberately tiny limits so the "limit reached" test doesn't
      // need to create dozens of rows to hit it.
      const limit = type === PlanType.ENTERPRISE ? null : 1;
      for (const resource of Object.values(ResourceType)) {
        const exists = await entitlementRepo.findOne({
          where: { planId: plan.id, resource },
        });
        if (!exists) {
          await entitlementRepo.save(
            entitlementRepo.create({ planId: plan.id, resource, limit }),
          );
        }
      }
    }
  });

  afterAll(async () => {
    if (createdBusinessIds.length) {
      await dataSource
        .getRepository(Business)
        .delete(createdBusinessIds)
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

  async function createCompletedUserWithTrial(): Promise<{
    id: string;
    accessToken: string;
  }> {
    const userRepo = dataSource.getRepository(User);
    const user = await userRepo.save(
      userRepo.create({
        email: `phase3-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`,
        fullName: 'Phase 3 Test User',
        passwordHash: await bcrypt.hash('Test1234!', 10),
        isVerified: true,
        isActive: true,
        registrationStatus: RegistrationStatus.COMPLETED,
      }),
    );
    createdUserIds.push(user.id);

    await dataSource.getRepository(Subscription).save(
      dataSource.getRepository(Subscription).create({
        accountId: user.id,
        planId: freePlan.id,
        billingCycle: BillingCycle.MONTHLY,
        status: SubscriptionStatus.TRIAL,
        startsAt: new Date(),
        expiresAt: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
      }),
    );

    const loginRes = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ identifier: user.email, password: 'Test1234!' })
      .expect(201);

    return {
      id: user.id,
      accessToken: (loginRes.body as { accessToken: string }).accessToken,
    };
  }

  it('creates a 14-day FREE-plan trial subscription on real signup completion', async () => {
    const email = `phase3-signup-${Date.now()}@example.com`;
    const phone = `98${Date.now().toString().slice(-8)}`;

    const registerRes = await request(app.getHttpServer())
      .post('/auth/register')
      .send({ phone, email, fullName: 'Signup Flow User' })
      .expect(201);
    let registrationToken = (registerRes.body as { registrationToken: string })
      .registrationToken;

    const otpRow = await dataSource
      .getRepository(EmalOtp)
      .findOne({ where: { email }, order: { createdAt: 'DESC' } });
    expect(otpRow).toBeDefined();

    const verifyRes = await request(app.getHttpServer())
      .post('/auth/verify-otp')
      .send({ registrationToken, otp: otpRow!.otp })
      .expect(201);
    registrationToken = (verifyRes.body as { registrationToken: string })
      .registrationToken;

    const planRes = await request(app.getHttpServer())
      .post('/auth/choose-plan')
      .send({ registrationToken, tenantType: 'business' })
      .expect(201);
    registrationToken = (planRes.body as { registrationToken: string })
      .registrationToken;

    const setPasswordRes = await request(app.getHttpServer())
      .post('/auth/set-password')
      .send({ registrationToken, password: 'Test1234!' })
      .expect(201);
    const { accessToken, user } = setPasswordRes.body as {
      accessToken: string;
      user: { id: string };
    };
    createdUserIds.push(user.id);

    const subscription = await dataSource.getRepository(Subscription).findOne({
      where: { accountId: user.id },
      relations: { plan: true },
    });
    expect(subscription).toBeDefined();
    expect(subscription!.status).toBe(SubscriptionStatus.TRIAL);
    expect(subscription!.plan.type).toBe(PlanType.FREE);
    const daysUntilExpiry =
      (subscription!.expiresAt.getTime() - subscription!.startsAt.getTime()) /
      (24 * 60 * 60 * 1000);
    expect(Math.round(daysUntilExpiry)).toBe(14);

    const meRes = await request(app.getHttpServer())
      .get('/subscription/me')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);
    const meBody = meRes.body as { plan: { type: string }; status: string };
    expect(meBody.plan.type).toBe(PlanType.FREE);
    expect(meBody.status).toBe(SubscriptionStatus.TRIAL);
  });

  it('returns 403 PLAN_LIMIT_REACHED once the FREE plan business limit (1) is hit', async () => {
    const { accessToken } = await createCompletedUserWithTrial();

    const firstRes = await request(app.getHttpServer())
      .post('/businesses')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ name: 'First Business' })
      .expect(201);
    createdBusinessIds.push((firstRes.body as { id: string }).id);

    const secondRes = await request(app.getHttpServer())
      .post('/businesses')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ name: 'Second Business' });

    expect(secondRes.status).toBe(403);
    const body = secondRes.body as {
      code: string;
      resource: string;
      limit: number;
      used: number;
    };
    expect(body.code).toBe('PLAN_LIMIT_REACHED');
    expect(body.resource).toBe(ResourceType.BUSINESS);
    expect(body.limit).toBe(1);
    expect(body.used).toBe(1);
  });

  it('reflects correct usage vs. limit on GET /subscription/me after creating a business', async () => {
    const { accessToken } = await createCompletedUserWithTrial();

    const createRes = await request(app.getHttpServer())
      .post('/businesses')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ name: 'Usage Check Business' })
      .expect(201);
    createdBusinessIds.push((createRes.body as { id: string }).id);

    const meRes = await request(app.getHttpServer())
      .get('/subscription/me')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    const usage = (
      meRes.body as {
        usage: Array<{
          resource: ResourceType;
          limit: number | null;
          used: number;
        }>;
      }
    ).usage;
    const businessUsage = usage.find(
      (u) => u.resource === ResourceType.BUSINESS,
    );
    expect(businessUsage).toEqual({
      resource: ResourceType.BUSINESS,
      limit: 1,
      used: 1,
    });
  });

  it('a tenant cannot change their own plan (POST/PATCH /subscriptions both 403)', async () => {
    const { accessToken } = await createCompletedUserWithTrial();

    await request(app.getHttpServer())
      .post('/subscriptions')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        planType: PlanType.ENTERPRISE,
        billingCycle: BillingCycle.MONTHLY,
        startsAt: new Date().toISOString(),
        expiresAt: new Date(Date.now() + 86400000).toISOString(),
      })
      .expect(403);

    await request(app.getHttpServer())
      .patch('/subscriptions/upgrade')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ planType: PlanType.ENTERPRISE })
      .expect(403);

    // Confirmed still on the original FREE trial plan, unchanged.
    const meRes = await request(app.getHttpServer())
      .get('/subscription/me')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);
    expect((meRes.body as { plan: { type: string } }).plan.type).toBe(
      PlanType.FREE,
    );
  });
});
