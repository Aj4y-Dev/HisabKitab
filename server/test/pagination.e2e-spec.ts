import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { ConfigType } from '@nestjs/config';
import { DataSource } from 'typeorm';
import request from 'supertest';
import { App } from 'supertest/types';
import * as bcrypt from 'bcrypt';
import { AppModule } from '../src/app.module';
import { User } from '../src/auth/entities/auth.entity';
import { RegistrationStatus } from '../src/auth/enums';
import { Product } from '../src/product/entities/product.entity';
import { Supplier } from '../src/supplier/entities/supplier.entity';
import { PaymentMethod } from '../src/invoice/entities/invoice.entity';
import { Family } from '../src/families/entities/family.entity';
import {
  AuditLog,
  AuditAction,
  WorkspaceType,
} from '../src/audit-logs/entities/audit-log.entity';
import { Plan } from '../src/plans/entities/plan.entity';
import { PlanEntitlement } from '../src/plans/entities/plan-entitlement.entity';
import { PlanFeature } from '../src/plans/entities/plan-feature.entity';
import {
  PlanType,
  BillingCycle,
  SubscriptionStatus,
} from '../src/subscription/enums';
import { Subscription } from '../src/subscription/entities/subscription.entity';
import { ResourceType, FeatureKey } from '../src/plans/enums';
import jwtConfiguration from '../src/config/jwt.config';
import { truncateTestDataStandalone } from './utils/db-cleanup';

/**
 * Root-cause regression test for the "Provided skip value is not a
 * number" bug: ValidationPipe (whitelist/transform/
 * enableImplicitConversion) is now registered globally via an APP_PIPE
 * provider in AppModule (see src/app.module.ts), not just imperatively
 * in main.ts's bootstrap() — which every e2e spec's
 * `Test.createTestingModule({ imports: [AppModule] })` never runs. Before
 * this fix, any list endpoint called with NO query params at all (no
 * explicit page/limit) silently never got PaginationQueryDto's class
 * defaults (`page = 1`, `limit = 20`) applied in whichever e2e suite
 * didn't separately re-register the pipe — and in production, more
 * importantly, forbidNonWhitelisted/transform were only ever active
 * because main.ts happened to also call it a second time there.
 *
 * This suite proves `?page=2&limit=10` actually returns the SECOND page
 * (not a duplicate of page 1, not every row) across every kind of list
 * endpoint in play: a plain PaginationQueryDto-extending business list
 * (products), a heavier one with real business-logic rows (invoices),
 * one with no explicit ORDER BY at all (suppliers — chosen over
 * "customers" from the request, since GET .../customers is deliberately
 * unpaginated per backend-gaps.md #12: it returns a bare array, nothing
 * to paginate), and a family-scoped list (audit-logs) to prove the fix
 * isn't business-module-specific. Assertions are ordering-agnostic
 * (union/overlap checks) since not every one of these orders its rows
 * the same way.
 */
describe('Pagination correctness across list endpoints (e2e)', () => {
  let app: INestApplication<App>;
  let dataSource: DataSource;
  let jwtService: JwtService;
  let jwtConfig: ConfigType<typeof jwtConfiguration>;
  let enterprisePlan: Plan;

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
    const entitlementRepo = dataSource.getRepository(PlanEntitlement);
    const featureRepo = dataSource.getRepository(PlanFeature);

    enterprisePlan =
      (await planRepo.findOne({ where: { type: PlanType.ENTERPRISE } })) ??
      (await planRepo.save(
        planRepo.create({
          type: PlanType.ENTERPRISE,
          name: PlanType.ENTERPRISE,
          priceMonthly: 999,
          priceYearly: 9999,
        }),
      ));
    for (const resource of Object.values(ResourceType)) {
      const exists = await entitlementRepo.findOne({
        where: { planId: enterprisePlan.id, resource },
      });
      if (!exists) {
        await entitlementRepo.save(
          entitlementRepo.create({
            planId: enterprisePlan.id,
            resource,
            limit: null,
          }),
        );
      }
    }
    for (const feature of Object.values(FeatureKey)) {
      const exists = await featureRepo.findOne({
        where: { planId: enterprisePlan.id, feature },
      });
      if (!exists) {
        await featureRepo.save(
          featureRepo.create({
            planId: enterprisePlan.id,
            feature,
            enabled: true,
          }),
        );
      }
    }
  });

  afterAll(async () => {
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

  async function createOwner(): Promise<{ user: User; token: string }> {
    const user = await dataSource.getRepository(User).save(
      dataSource.getRepository(User).create({
        email: `pagination-owner-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`,
        fullName: 'Pagination Owner',
        passwordHash: await bcrypt.hash('Test1234!', 10),
        isVerified: true,
        isActive: true,
        registrationStatus: RegistrationStatus.COMPLETED,
      }),
    );
    await dataSource.getRepository(Subscription).save(
      dataSource.getRepository(Subscription).create({
        accountId: user.id,
        planId: enterprisePlan.id,
        billingCycle: BillingCycle.MONTHLY,
        status: SubscriptionStatus.ACTIVE,
        startsAt: new Date(),
        expiresAt: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
      }),
    );
    return { user, token: await mintAccessToken(user.id) };
  }

  interface PaginatedBody {
    data: Array<{ id: string }>;
    meta: { page: number; limit: number; total: number };
  }

  /** Asserts page1/page2 (limit 10 each, 15 seeded rows) split 10/5, with no overlap and full coverage. */
  function assertCleanSplit(
    page1: PaginatedBody,
    page2: PaginatedBody,
    expectedIds: Set<string>,
  ) {
    expect(page1.meta).toMatchObject({ page: 1, limit: 10, total: 15 });
    expect(page2.meta).toMatchObject({ page: 2, limit: 10, total: 15 });
    expect(page1.data).toHaveLength(10);
    expect(page2.data).toHaveLength(5);

    const page1Ids = page1.data.map((r) => r.id);
    const page2Ids = page2.data.map((r) => r.id);
    const overlap = page1Ids.filter((id) => page2Ids.includes(id));
    expect(overlap).toHaveLength(0);

    const union = new Set([...page1Ids, ...page2Ids]);
    expect(union.size).toBe(15);
    for (const id of union) {
      expect(expectedIds.has(id)).toBe(true);
    }
  }

  it('GET .../products?page=2&limit=10 returns the real second page, not a NaN-skip failure', async () => {
    const { token } = await createOwner();
    const businessRes = await request(app.getHttpServer())
      .post('/businesses')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Pagination Products Biz' })
      .expect(201);
    const businessId = (businessRes.body as { id: string }).id;

    const productRepo = dataSource.getRepository(Product);
    const products = await productRepo.save(
      Array.from({ length: 15 }, (_, i) =>
        productRepo.create({
          businessId,
          name: `Pagination Product ${i}`,
          createdAt: new Date(Date.now() + i * 1000),
        }),
      ),
    );
    const expectedIds = new Set(products.map((p) => p.id));

    const page1 = await request(app.getHttpServer())
      .get(`/businesses/${businessId}/products`)
      .query({ page: 1, limit: 10 })
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    const page2 = await request(app.getHttpServer())
      .get(`/businesses/${businessId}/products`)
      .query({ page: 2, limit: 10 })
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    assertCleanSplit(
      page1.body as PaginatedBody,
      page2.body as PaginatedBody,
      expectedIds,
    );

    // The exact bug this regression-tests: no query params at all must
    // not 500 — defaults (page=1, limit=20) must actually apply.
    const noParams = await request(app.getHttpServer())
      .get(`/businesses/${businessId}/products`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(
      (noParams.body as { meta: { page: number; limit: number } }).meta,
    ).toMatchObject({
      page: 1,
      limit: 20,
    });
  });

  it('GET .../invoices?page=2&limit=10 returns the real second page', async () => {
    // 15 sequential invoice-creation requests (each its own transaction,
    // over a remote pooled connection) comfortably exceeds Jest's
    // default 20s per-test timeout — not what this test is about.
    const { token } = await createOwner();
    const businessRes = await request(app.getHttpServer())
      .post('/businesses')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Pagination Invoices Biz' })
      .expect(201);
    const businessId = (businessRes.body as { id: string }).id;

    const productRes = await request(app.getHttpServer())
      .post(`/businesses/${businessId}/products`)
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Invoice Fodder', sellingPrice: 100, currentStock: 1000 })
      .expect(201);
    const productId = (productRes.body as { id: string }).id;

    const invoiceIds: string[] = [];
    for (let i = 0; i < 15; i++) {
      const res = await request(app.getHttpServer())
        .post(`/businesses/${businessId}/invoices`)
        .set('Authorization', `Bearer ${token}`)
        .send({
          paymentMethod: PaymentMethod.CASH,
          items: [{ productId, quantity: 1 }],
        })
        .expect(201);
      invoiceIds.push((res.body as { id: string }).id);
    }
    const expectedIds = new Set(invoiceIds);

    const page1 = await request(app.getHttpServer())
      .get(`/businesses/${businessId}/invoices`)
      .query({ page: 1, limit: 10 })
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    const page2 = await request(app.getHttpServer())
      .get(`/businesses/${businessId}/invoices`)
      .query({ page: 2, limit: 10 })
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    assertCleanSplit(
      page1.body as PaginatedBody,
      page2.body as PaginatedBody,
      expectedIds,
    );
  }, 60000);

  it('GET .../suppliers?page=2&limit=10 returns the real second page (no explicit ORDER BY on this one)', async () => {
    const { token } = await createOwner();
    const businessRes = await request(app.getHttpServer())
      .post('/businesses')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Pagination Suppliers Biz' })
      .expect(201);
    const businessId = (businessRes.body as { id: string }).id;

    const supplierRepo = dataSource.getRepository(Supplier);
    const suppliers = await supplierRepo.save(
      Array.from({ length: 15 }, (_, i) =>
        supplierRepo.create({ businessId, name: `Pagination Supplier ${i}` }),
      ),
    );
    const expectedIds = new Set(suppliers.map((s) => s.id));

    const page1 = await request(app.getHttpServer())
      .get(`/businesses/${businessId}/suppliers`)
      .query({ page: 1, limit: 10 })
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    const page2 = await request(app.getHttpServer())
      .get(`/businesses/${businessId}/suppliers`)
      .query({ page: 2, limit: 10 })
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    assertCleanSplit(
      page1.body as PaginatedBody,
      page2.body as PaginatedBody,
      expectedIds,
    );
  });

  it('GET .../families/:familyId/audit-logs?page=2&limit=10 returns the real second page', async () => {
    const { user, token } = await createOwner();
    const family = await dataSource.getRepository(Family).save(
      dataSource.getRepository(Family).create({
        accountId: user.id,
        name: 'Pagination Family',
      }),
    );

    const auditRepo = dataSource.getRepository(AuditLog);
    const rows = await auditRepo.save(
      Array.from({ length: 15 }, (_, i) =>
        auditRepo.create({
          workspaceType: WorkspaceType.FAMILY,
          workspaceId: family.id,
          actorId: user.id,
          action: AuditAction.UPDATE,
          entityType: 'Family',
          entityId: family.id,
          createdAt: new Date(Date.now() + i * 1000),
        }),
      ),
    );
    const expectedIds = new Set(rows.map((r) => r.id));

    const page1 = await request(app.getHttpServer())
      .get(`/families/${family.id}/audit-logs`)
      .query({ page: 1, limit: 10 })
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    const page2 = await request(app.getHttpServer())
      .get(`/families/${family.id}/audit-logs`)
      .query({ page: 2, limit: 10 })
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    assertCleanSplit(
      page1.body as PaginatedBody,
      page2.body as PaginatedBody,
      expectedIds,
    );
  });
});
