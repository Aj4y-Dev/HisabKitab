import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { ConfigType } from '@nestjs/config';
import { DataSource } from 'typeorm';
import request from 'supertest';
import { App } from 'supertest/types';
import * as bcrypt from 'bcrypt';
import { AppModule } from '../src/app.module';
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
import { AccountSession } from '../src/auth/entities/account-session.entity';
import { PlatformAdmin } from '../src/admin-auth/entities/platform-admin.entity';
import { AdminRole } from '../src/admin-rbac/entities/admin-role.entity';
import { AdminRoleName } from '../src/admin-rbac/enums';
import { Business } from '../src/businesses/entities/business.entity';
import { Family } from '../src/families/entities/family.entity';
import { truncateTestDataStandalone } from './utils/db-cleanup';

describe('Phase 5: Admin endpoints (e2e)', () => {
  let app: INestApplication<App>;
  let dataSource: DataSource;
  let jwtService: JwtService;
  let adminJwtConfig: ConfigType<typeof adminJwtConfiguration>;

  let freePlan: Plan;
  let proPlan: Plan;
  const roleIds = new Map<AdminRoleName, string>();
  const adminTokens = new Map<AdminRoleName, string>();

  const createdUserIds: string[] = [];
  const createdAdminIds: string[] = [];
  const createdBusinessIds: string[] = [];
  const createdFamilyIds: string[] = [];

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
    adminJwtConfig = moduleFixture.get(adminJwtConfiguration.KEY);

    const planRepo = dataSource.getRepository(Plan);
    // Deliberately only FREE + PRO — BASIC/ENTERPRISE are left unseeded
    // so the "create a plan" test has a real, not-yet-existing type to
    // use.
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
    const entitlementRepo = dataSource.getRepository(PlanEntitlement);
    for (const plan of [freePlan, proPlan]) {
      for (const resource of Object.values(ResourceType)) {
        await entitlementRepo.save(
          entitlementRepo.create({ planId: plan.id, resource, limit: 100 }),
        );
      }
    }

    const roleRepo = dataSource.getRepository(AdminRole);
    for (const roleName of Object.values(AdminRoleName)) {
      let role = await roleRepo.findOne({ where: { name: roleName } });
      if (!role) {
        role = await roleRepo.save(roleRepo.create({ name: roleName }));
      }
      roleIds.set(roleName, role.id);
    }

    for (const roleName of Object.values(AdminRoleName)) {
      const adminRepo = dataSource.getRepository(PlatformAdmin);
      const admin = await adminRepo.save(
        adminRepo.create({
          email: `phase5-${roleName.toLowerCase()}-${Date.now()}@hisabkitab.local`,
          passwordHash: await bcrypt.hash('irrelevant-not-used', 10),
          fullName: `Phase 5 ${roleName} Admin`,
          roleId: roleIds.get(roleName)!,
          mfaEnabled: false,
          isActive: true,
        }),
      );
      createdAdminIds.push(admin.id);

      const token = await jwtService.signAsync(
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
      adminTokens.set(roleName, token);
    }
  });

  afterAll(async () => {
    if (createdBusinessIds.length) {
      await dataSource
        .getRepository(Business)
        .delete(createdBusinessIds)
        .catch(() => undefined);
    }
    if (createdFamilyIds.length) {
      await dataSource
        .getRepository(Family)
        .delete(createdFamilyIds)
        .catch(() => undefined);
    }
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

  function tokenFor(role: AdminRoleName): string {
    return adminTokens.get(role)!;
  }

  async function createTenantUser(
    planId: string = freePlan.id,
    status: SubscriptionStatus = SubscriptionStatus.ACTIVE,
  ): Promise<{ id: string; subscriptionId: string }> {
    const userRepo = dataSource.getRepository(User);
    const user = await userRepo.save(
      userRepo.create({
        email: `phase5-user-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`,
        fullName: 'Phase 5 Tenant User',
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
        expiresAt: new Date(Date.now() + 300 * 24 * 60 * 60 * 1000),
      }),
    );

    return { id: user.id, subscriptionId: subscription.id };
  }

  // ── Role-based permission tests (one per explicit requirement) ──────

  it('ANALYST can read the dashboard but cannot suspend an account', async () => {
    const { id: accountId } = await createTenantUser();

    await request(app.getHttpServer())
      .get('/api/admin/v1/dashboard/stats')
      .set('Authorization', `Bearer ${tokenFor(AdminRoleName.ANALYST)}`)
      .expect(200);

    await request(app.getHttpServer())
      .post(`/api/admin/v1/accounts/${accountId}/suspend`)
      .set('Authorization', `Bearer ${tokenFor(AdminRoleName.ANALYST)}`)
      .send({ reason: 'test' })
      .expect(403);
  });

  it('SUPPORT cannot override a subscription', async () => {
    const { subscriptionId } = await createTenantUser();

    await request(app.getHttpServer())
      .post(`/api/admin/v1/subscriptions/${subscriptionId}/override`)
      .set('Authorization', `Bearer ${tokenFor(AdminRoleName.SUPPORT)}`)
      .send({ planId: proPlan.id, reason: 'test' })
      .expect(403);
  });

  it('BILLING cannot suspend an account', async () => {
    const { id: accountId } = await createTenantUser();

    await request(app.getHttpServer())
      .post(`/api/admin/v1/accounts/${accountId}/suspend`)
      .set('Authorization', `Bearer ${tokenFor(AdminRoleName.BILLING)}`)
      .send({ reason: 'test' })
      .expect(403);
  });

  it('MODERATOR cannot change plans', async () => {
    await request(app.getHttpServer())
      .patch(`/api/admin/v1/plans/${proPlan.id}`)
      .set('Authorization', `Bearer ${tokenFor(AdminRoleName.MODERATOR)}`)
      .send({ priceMonthly: 1 })
      .expect(403);
  });

  // ── Functional smoke coverage ────────────────────────────────────────

  it('dashboard stats returns the expected shape', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/admin/v1/dashboard/stats')
      .set('Authorization', `Bearer ${tokenFor(AdminRoleName.SUPER_ADMIN)}`)
      .expect(200);

    const body = res.body as Record<string, unknown>;
    expect(typeof body.totalAccounts).toBe('number');
    expect(Array.isArray(body.signupsPerDay)).toBe(true);
    expect(typeof body.mrr).toBe('number');
    expect(typeof body.revenueLast30Days).toBe('number');
  });

  it('accounts: list, detail, soft-delete, restore, force-logout', async () => {
    const { id: accountId } = await createTenantUser();
    const superToken = tokenFor(AdminRoleName.SUPER_ADMIN);

    const listRes = await request(app.getHttpServer())
      .get('/api/admin/v1/accounts')
      .set('Authorization', `Bearer ${superToken}`)
      .expect(200);
    expect(
      (listRes.body as { data: Array<{ id: string }> }).data.some(
        (a) => a.id === accountId,
      ),
    ).toBe(true);

    const detailRes = await request(app.getHttpServer())
      .get(`/api/admin/v1/accounts/${accountId}`)
      .set('Authorization', `Bearer ${superToken}`)
      .expect(200);
    const detail = detailRes.body as {
      profile: { id: string };
      usage: unknown[];
      sessions: unknown[];
    };
    expect(detail.profile.id).toBe(accountId);
    expect(Array.isArray(detail.usage)).toBe(true);

    // force-logout
    await dataSource.getRepository(AccountSession).save(
      dataSource.getRepository(AccountSession).create({
        userId: accountId,
        hashedRefreshToken: 'irrelevant',
        lastActiveAt: new Date(),
      }),
    );
    const logoutRes = await request(app.getHttpServer())
      .post(`/api/admin/v1/accounts/${accountId}/force-logout`)
      .set('Authorization', `Bearer ${superToken}`)
      .expect(201);
    expect((logoutRes.body as { revoked: number }).revoked).toBe(1);

    // soft-delete + restore
    await request(app.getHttpServer())
      .post(`/api/admin/v1/accounts/${accountId}/soft-delete`)
      .set('Authorization', `Bearer ${superToken}`)
      .send({ reason: 'test cleanup' })
      .expect(201);

    const deletedUser = await dataSource
      .getRepository(User)
      .findOneOrFail({ where: { id: accountId } });
    expect(deletedUser.deletedAt).not.toBeNull();

    const loginAttempt = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ identifier: deletedUser.email, password: 'Test1234!' });
    expect(loginAttempt.status).toBe(401);

    await request(app.getHttpServer())
      .post(`/api/admin/v1/accounts/${accountId}/restore`)
      .set('Authorization', `Bearer ${superToken}`)
      .expect(201);

    const restoredUser = await dataSource
      .getRepository(User)
      .findOneOrFail({ where: { id: accountId } });
    expect(restoredUser.deletedAt).toBeNull();
  });

  it('workspaces: list and detail for businesses and families', async () => {
    const { id: accountId } = await createTenantUser();
    const superToken = tokenFor(AdminRoleName.SUPER_ADMIN);

    const business = await dataSource.getRepository(Business).save(
      dataSource.getRepository(Business).create({
        accountId,
        name: 'Phase 5 Business',
      }),
    );
    createdBusinessIds.push(business.id);
    const family = await dataSource.getRepository(Family).save(
      dataSource.getRepository(Family).create({
        accountId,
        name: 'Phase 5 Family',
      }),
    );
    createdFamilyIds.push(family.id);

    const businessList = await request(app.getHttpServer())
      .get('/api/admin/v1/workspaces/businesses')
      .set('Authorization', `Bearer ${superToken}`)
      .expect(200);
    expect(
      (businessList.body as { data: Array<{ id: string }> }).data.some(
        (b) => b.id === business.id,
      ),
    ).toBe(true);

    const businessDetail = await request(app.getHttpServer())
      .get(`/api/admin/v1/workspaces/businesses/${business.id}`)
      .set('Authorization', `Bearer ${superToken}`)
      .expect(200);
    expect((businessDetail.body as { owner: { id: string } }).owner.id).toBe(
      accountId,
    );

    const familyList = await request(app.getHttpServer())
      .get('/api/admin/v1/workspaces/families')
      .set('Authorization', `Bearer ${superToken}`)
      .expect(200);
    expect(
      (familyList.body as { data: Array<{ id: string }> }).data.some(
        (f) => f.id === family.id,
      ),
    ).toBe(true);

    await request(app.getHttpServer())
      .get(`/api/admin/v1/workspaces/families/${family.id}`)
      .set('Authorization', `Bearer ${superToken}`)
      .expect(200);
  });

  it('subscriptions: list, detail, override, extend-trial, cancel', async () => {
    const { subscriptionId } = await createTenantUser(
      freePlan.id,
      SubscriptionStatus.TRIAL,
    );
    const superToken = tokenFor(AdminRoleName.SUPER_ADMIN);

    await request(app.getHttpServer())
      .get('/api/admin/v1/subscriptions')
      .set('Authorization', `Bearer ${superToken}`)
      .expect(200);

    await request(app.getHttpServer())
      .get(`/api/admin/v1/subscriptions/${subscriptionId}`)
      .set('Authorization', `Bearer ${superToken}`)
      .expect(200);

    const beforeExtend = await dataSource
      .getRepository(Subscription)
      .findOneOrFail({ where: { id: subscriptionId } });

    const extendRes = await request(app.getHttpServer())
      .post(`/api/admin/v1/subscriptions/${subscriptionId}/extend-trial`)
      .set('Authorization', `Bearer ${superToken}`)
      .send({ days: 7, reason: 'goodwill' })
      .expect(201);
    expect(
      new Date((extendRes.body as { expiresAt: string }).expiresAt).getTime(),
    ).toBeGreaterThan(beforeExtend.expiresAt.getTime());

    const overrideRes = await request(app.getHttpServer())
      .post(`/api/admin/v1/subscriptions/${subscriptionId}/override`)
      .set('Authorization', `Bearer ${superToken}`)
      .send({ planId: proPlan.id, reason: 'manual upgrade' })
      .expect(201);
    expect((overrideRes.body as { planId: string }).planId).toBe(proPlan.id);

    await request(app.getHttpServer())
      .post(`/api/admin/v1/subscriptions/${subscriptionId}/cancel`)
      .set('Authorization', `Bearer ${superToken}`)
      .send({ reason: 'account closing' })
      .expect(201);

    const cancelled = await dataSource
      .getRepository(Subscription)
      .findOneOrFail({ where: { id: subscriptionId } });
    expect(cancelled.status).toBe(SubscriptionStatus.CANCELLED);
  });

  it('plans: list, create, update, and refuse to deactivate a plan still in use', async () => {
    const superToken = tokenFor(AdminRoleName.SUPER_ADMIN);

    await request(app.getHttpServer())
      .get('/api/admin/v1/plans')
      .set('Authorization', `Bearer ${superToken}`)
      .expect(200);

    const createRes = await request(app.getHttpServer())
      .post('/api/admin/v1/plans')
      .set('Authorization', `Bearer ${superToken}`)
      .send({
        type: 'enterprise',
        name: 'Enterprise',
        priceMonthly: 7999,
        priceYearly: 79999,
        entitlements: [{ resource: 'business', unlimited: true }],
      })
      .expect(201);
    const newPlanId = (createRes.body as { id: string }).id;

    await request(app.getHttpServer())
      .patch(`/api/admin/v1/plans/${newPlanId}`)
      .set('Authorization', `Bearer ${superToken}`)
      .send({ priceMonthly: 8999 })
      .expect(200);

    const detailRes = await request(app.getHttpServer())
      .get(`/api/admin/v1/plans/${newPlanId}`)
      .set('Authorization', `Bearer ${superToken}`)
      .expect(200);
    expect(
      Number((detailRes.body as { priceMonthly: string }).priceMonthly),
    ).toBe(8999);

    // proPlan is still referenced by at least one subscription from an
    // earlier test in this file — deactivating it must be refused.
    await request(app.getHttpServer())
      .post(`/api/admin/v1/plans/${proPlan.id}/deactivate`)
      .set('Authorization', `Bearer ${superToken}`)
      .expect(400);

    // The freshly-created plan has no subscriptions — deactivating it
    // must succeed.
    await request(app.getHttpServer())
      .post(`/api/admin/v1/plans/${newPlanId}/deactivate`)
      .set('Authorization', `Bearer ${superToken}`)
      .expect(201);
  });

  // ── Privacy rule: no tenant financial data in any admin response ────

  it('no admin GET endpoint ever returns tenant financial record fields', async () => {
    const { id: accountId } = await createTenantUser();
    const business = await dataSource
      .getRepository(Business)
      .save(
        dataSource
          .getRepository(Business)
          .create({ accountId, name: 'Privacy Scan Business' }),
      );
    createdBusinessIds.push(business.id);
    const family = await dataSource
      .getRepository(Family)
      .save(
        dataSource
          .getRepository(Family)
          .create({ accountId, name: 'Privacy Scan Family' }),
      );
    createdFamilyIds.push(family.id);

    const superToken = tokenFor(AdminRoleName.SUPER_ADMIN);

    const endpoints = [
      '/api/admin/v1/dashboard/stats',
      '/api/admin/v1/accounts',
      `/api/admin/v1/accounts/${accountId}`,
      '/api/admin/v1/workspaces/businesses',
      `/api/admin/v1/workspaces/businesses/${business.id}`,
      '/api/admin/v1/workspaces/families',
      `/api/admin/v1/workspaces/families/${family.id}`,
      '/api/admin/v1/subscriptions',
      '/api/admin/v1/plans',
      '/api/admin/v1/payments',
    ];

    // Substrings that would only ever appear via a leaked tenant
    // financial record — never via account/workspace/subscription/plan
    // metadata or counts. Checked case-insensitively against every key
    // name found anywhere in each response body.
    const forbiddenKeySubstrings = [
      'invoice',
      'khata',
      'customer',
      'income',
      'expense',
      'loan',
      // Not plain 'bill' — subscriptions legitimately have a
      // `billingCycle` field, which would otherwise false-positive.
      'billpayer',
      'billamount',
      'billdue',
      'allowance',
      'budget',
      'savingsgoal',
      'goalcontribution',
      'purchase',
      'stocktransaction',
      'supplier',
    ];

    // A bare count (e.g. counts.invoices: 3, a plain number) is exactly
    // what the Phase 5 spec asks workspace list/detail to show — only a
    // STRUCTURED value (an object, or an array of them) under a
    // forbidden-sounding key would mean an actual financial record
    // leaked, so only those are flagged.
    function collectStructuredKeys(value: unknown, keys: Set<string>): void {
      if (Array.isArray(value)) {
        for (const item of value) collectStructuredKeys(item, keys);
      } else if (value && typeof value === 'object') {
        for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
          const isStructured =
            (v && typeof v === 'object') ||
            (Array.isArray(v) && v.length > 0 && typeof v[0] === 'object');
          if (isStructured) {
            keys.add(k.toLowerCase());
          }
          collectStructuredKeys(v, keys);
        }
      }
    }

    for (const path of endpoints) {
      const res = await request(app.getHttpServer())
        .get(path)
        .set('Authorization', `Bearer ${superToken}`);
      expect(res.status).toBe(200);

      const keys = new Set<string>();
      collectStructuredKeys(res.body, keys);

      for (const key of keys) {
        for (const forbidden of forbiddenKeySubstrings) {
          if (key.includes(forbidden)) {
            throw new Error(
              `Forbidden key "${key}" (matches "${forbidden}") found in response for ${path}`,
            );
          }
        }
      }
    }
  });
});
