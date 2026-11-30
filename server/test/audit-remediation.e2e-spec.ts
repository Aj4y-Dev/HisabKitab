import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigType } from '@nestjs/config';
import { DataSource } from 'typeorm';
import request from 'supertest';
import { App } from 'supertest/types';
import * as bcrypt from 'bcrypt';
import { AppModule } from '../src/app.module';
import { User } from '../src/auth/entities/auth.entity';
import { RegistrationStatus } from '../src/auth/enums';
import { Business } from '../src/businesses/entities/business.entity';
import { Product, ProductStatus } from '../src/product/entities/product.entity';
import { Supplier } from '../src/supplier/entities/supplier.entity';
import { Customer } from '../src/customer/entities/customer.entity';
import { Subscription } from '../src/subscription/entities/subscription.entity';
import {
  PlanType,
  BillingCycle,
  SubscriptionStatus,
} from '../src/subscription/enums';
import { Plan } from '../src/plans/entities/plan.entity';
import { PlanEntitlement } from '../src/plans/entities/plan-entitlement.entity';
import { PlanFeature } from '../src/plans/entities/plan-feature.entity';
import { ResourceType, FeatureKey } from '../src/plans/enums';
import jwtConfiguration from '../src/config/jwt.config';
import { truncateTestDataStandalone } from './utils/db-cleanup';

/**
 * Phase 6 e2e coverage for the audit remediation (Phases 1-4).
 *
 * NOTE for whoever runs this: under NODE_ENV=test (which Jest sets, and
 * which test/global-setup.ts enforces before anything else runs), the
 * real AppModule connects to DATABASE_URL_TEST — never DATABASE_URL —
 * with schema brought up to date via migration:run, never
 * `synchronize`. See test/global-setup.ts for the full safety chain.
 *

 * Auth fixtures bypass the OTP/choose-plan/set-password signup flow (that
 * flow sends real email) by inserting pre-completed Users directly via
 * the repository, then minting a real access token the same way
 * AuthService does — so every request still goes through the real
 * JwtAuthGuard/AccessTokenStrategy, just without needing to drive email
 * OTP in a test.
 */
describe('Audit remediation (e2e)', () => {
  let app: INestApplication<App>;
  let dataSource: DataSource;
  let jwtService: JwtService;
  let jwtConfig: ConfigType<typeof jwtConfiguration>;

  const createdUserIds: string[] = [];
  const createdBusinessIds: string[] = [];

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
  });

  afterAll(async () => {
    // Best-effort narrow cleanup first (in FK-safe order — children
    // before parents; businesses cascade most of their own children on
    // delete, so this is mostly belt-and-suspenders)...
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

    // ...then a full truncate of the test DB's non-protected tables, so
    // the NEXT suite in this run (jest-e2e.json pins maxWorkers to 1,
    // so suites run one at a time) starts clean regardless of whether
    // anything above missed something. See test/utils/db-cleanup.ts for
    // what's protected (admin_audit_logs, seeded RBAC reference data).
    await truncateTestDataStandalone();
  });

  // Phase 3: EntitlementGuard fails closed (403 NO_SUBSCRIPTION) for any
  // account with no subscription row at all — correct for production
  // (every real signup gets one), but every fixture user in THIS file
  // needs one too now, since many tests here create several
  // businesses/products/invoices per user and aren't testing entitlement
  // limits at all. Giving every fixture an unlimited ENTERPRISE plan
  // keeps this file's actual scenarios (stock races, pagination,
  // invoice numbering, etc.) decoupled from plan limits entirely — the
  // dedicated limit-reached test lives in
  // test/phase3-plans-entitlements.e2e-spec.ts instead.
  let enterprisePlanId: string | undefined;

  async function ensureEnterprisePlan(): Promise<string> {
    if (enterprisePlanId) return enterprisePlanId;

    const planRepo = dataSource.getRepository(Plan);
    let plan = await planRepo.findOne({
      where: { type: PlanType.ENTERPRISE },
    });
    if (!plan) {
      plan = await planRepo.save(
        planRepo.create({
          type: PlanType.ENTERPRISE,
          name: 'Enterprise',
          priceMonthly: 0,
          priceYearly: 0,
        }),
      );
    }

    const entitlementRepo = dataSource.getRepository(PlanEntitlement);
    for (const resource of Object.values(ResourceType)) {
      const exists = await entitlementRepo.findOne({
        where: { planId: plan.id, resource },
      });
      if (!exists) {
        await entitlementRepo.save(
          entitlementRepo.create({ planId: plan.id, resource, limit: null }),
        );
      }
    }

    const featureRepo = dataSource.getRepository(PlanFeature);
    for (const feature of Object.values(FeatureKey)) {
      const exists = await featureRepo.findOne({
        where: { planId: plan.id, feature },
      });
      if (!exists) {
        await featureRepo.save(
          featureRepo.create({ planId: plan.id, feature, enabled: true }),
        );
      }
    }

    enterprisePlanId = plan.id;
    return plan.id;
  }

  async function createUser(): Promise<{ id: string; token: string }> {
    const userRepo = dataSource.getRepository(User);
    const passwordHash = await bcrypt.hash('Test1234!', 10);
    const user = await userRepo.save(
      userRepo.create({
        email: `e2e-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`,
        fullName: 'E2E Test User',
        passwordHash,
        isVerified: true,
        isActive: true,
        registrationStatus: RegistrationStatus.COMPLETED,
      }),
    );
    createdUserIds.push(user.id);

    const planId = await ensureEnterprisePlan();
    const subscriptionRepo = dataSource.getRepository(Subscription);
    await subscriptionRepo.save(
      subscriptionRepo.create({
        accountId: user.id,
        planId,
        billingCycle: BillingCycle.MONTHLY,
        status: SubscriptionStatus.ACTIVE,
        startsAt: new Date(),
        expiresAt: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
      }),
    );

    const token = await jwtService.signAsync(
      { sub: user.id, iss: 'hisabkitab-api', aud: 'hisabkitab-client' },
      {
        secret: jwtConfig.accessSecret,
        expiresIn: jwtConfig.accessExpiresIn,
        algorithm: 'HS256',
      },
    );

    return { id: user.id, token };
  }

  async function createBusiness(accountId: string): Promise<string> {
    const businessRepo = dataSource.getRepository(Business);
    const business = await businessRepo.save(
      businessRepo.create({ accountId, name: 'E2E Test Business' }),
    );
    createdBusinessIds.push(business.id);
    return business.id;
  }

  async function createProduct(
    businessId: string,
    overrides: Partial<Product> = {},
  ): Promise<Product> {
    const productRepo = dataSource.getRepository(Product);
    return productRepo.save(
      productRepo.create({
        businessId,
        name: 'E2E Test Product',
        sellingPrice: 100,
        purchasePrice: 50,
        taxRate: 0,
        currentStock: 10,
        minStock: 0,
        status: ProductStatus.ACTIVE,
        ...overrides,
      }),
    );
  }

  async function createSupplier(businessId: string): Promise<Supplier> {
    const supplierRepo = dataSource.getRepository(Supplier);
    return supplierRepo.save(
      supplierRepo.create({ businessId, name: 'E2E Test Supplier' }),
    );
  }

  async function createCustomer(businessId: string): Promise<Customer> {
    const customerRepo = dataSource.getRepository(Customer);
    return customerRepo.save(
      customerRepo.create({ businessId, name: 'E2E Test Customer' }),
    );
  }

  // ---------------------------------------------------------------------
  // 1. Global auth gate
  // ---------------------------------------------------------------------
  describe('global auth gate', () => {
    it('rejects a protected route with no token', async () => {
      await request(app.getHttpServer()).get('/businesses').expect(401);
    });

    it('allows a @Public route with no token', async () => {
      // /auth/login is @Public() — wrong credentials still means the
      // guard let the request through to the handler (401 from
      // AuthService, not from JwtAuthGuard).
      const res = await request(app.getHttpServer())
        .post('/auth/login')
        .send({ identifier: 'nobody@example.com', password: 'wrong' });
      expect(res.status).toBe(401);
    });
  });

  // ---------------------------------------------------------------------
  // 2. Cross-business access (BusinessAccessGuard + IDOR fixes)
  // ---------------------------------------------------------------------
  describe('cross-business access', () => {
    it("404/403s a user from business A reading business B's invoice/items/purchase items/cost summary", async () => {
      const ownerA = await createUser();
      const ownerB = await createUser();
      // ownerA needs a business of their own so BusinessAccessGuard has
      // something to authorize them for in the first place.
      await createBusiness(ownerA.id);
      const businessB = await createBusiness(ownerB.id);

      // A tries to list B's invoices via B's businessId in the URL —
      // BusinessAccessGuard should reject before the handler runs.
      await request(app.getHttpServer())
        .get(`/businesses/${businessB}/invoices`)
        .set('Authorization', `Bearer ${ownerA.token}`)
        .expect((res) => {
          expect([403, 404]).toContain(res.status);
        });

      // A tries to read B's purchase-cost report.
      await request(app.getHttpServer())
        .get(`/businesses/${businessB}/reports/product-costs`)
        .set('Authorization', `Bearer ${ownerA.token}`)
        .expect((res) => {
          expect([403, 404]).toContain(res.status);
        });
    });
  });

  // ---------------------------------------------------------------------
  // 3. Subscription plan/billing lockdown
  // ---------------------------------------------------------------------
  describe('subscription lockdown', () => {
    it('a normal user cannot upgrade their subscription or set plan fields', async () => {
      const user = await createUser();

      await request(app.getHttpServer())
        .patch('/subscriptions/upgrade')
        .set('Authorization', `Bearer ${user.token}`)
        .send({ planType: 'enterprise' })
        .expect(403);

      await request(app.getHttpServer())
        .post('/subscriptions')
        .set('Authorization', `Bearer ${user.token}`)
        .send({
          planType: 'enterprise',
          billingCycle: 'monthly',
          startsAt: new Date().toISOString(),
          expiresAt: new Date(Date.now() + 86400000).toISOString(),
        })
        .expect(403);
    });

    it('rejects a second subscription for the same account (duplicate prevention)', async () => {
      // createUser() already gives this account one (Enterprise)
      // subscription — exactly the precondition this test needs, no
      // separate manual insert required.
      const user = await createUser();

      // Mark this user as a platform admin so the request clears
      // PlatformAdminGuard and we're testing the duplicate check itself,
      // not the admin gate.
      await dataSource
        .getRepository(User)
        .update(user.id, { isSuperadmin: true });

      await request(app.getHttpServer())
        .post('/subscriptions')
        .set('Authorization', `Bearer ${user.token}`)
        .send({
          planType: 'pro',
          billingCycle: 'monthly',
          startsAt: new Date().toISOString(),
          expiresAt: new Date(Date.now() + 86400000).toISOString(),
        })
        .expect(409);
    });
  });

  // ---------------------------------------------------------------------
  // 4. Stock concurrency
  // ---------------------------------------------------------------------
  describe('stock concurrency', () => {
    it('two concurrent stock-outs on the last unit: only one succeeds, stock never negative', async () => {
      const owner = await createUser();
      const businessId = await createBusiness(owner.id);
      const product = await createProduct(businessId, { currentStock: 1 });

      const fireStockOut = () =>
        request(app.getHttpServer())
          .post(
            `/businesses/${businessId}/products/${product.id}/stock-transactions/stock-out`,
          )
          .set('Authorization', `Bearer ${owner.token}`)
          .send({ quantity: 1 });

      const [first, second] = await Promise.all([
        fireStockOut(),
        fireStockOut(),
      ]);

      const statuses = [first.status, second.status].sort();
      // Exactly one 201/200 success and one rejection (400) — never both
      // succeeding.
      expect(statuses.filter((s) => s === 201 || s === 200)).toHaveLength(1);

      const productRepo = dataSource.getRepository(Product);
      const reloaded = await productRepo.findOneBy({ id: product.id });
      expect(reloaded?.currentStock).toBe(0);
    });
  });

  // ---------------------------------------------------------------------
  // 5. Invoice numbering under concurrency
  // ---------------------------------------------------------------------
  describe('invoice numbering concurrency', () => {
    it('two concurrent invoice creations get unique invoice numbers, no 500', async () => {
      const owner = await createUser();
      const businessId = await createBusiness(owner.id);
      const product = await createProduct(businessId, { currentStock: 100 });

      const createInvoice = () =>
        request(app.getHttpServer())
          .post(`/businesses/${businessId}/invoices`)
          .set('Authorization', `Bearer ${owner.token}`)
          .send({
            items: [{ productId: product.id, quantity: 1 }],
            paymentMethod: 'CASH',
          });

      const [first, second] = await Promise.all([
        createInvoice(),
        createInvoice(),
      ]);

      for (const res of [first, second]) {
        expect(res.status).toBeLessThan(500);
      }
      if (first.status === 201 && second.status === 201) {
        const firstBody = first.body as { invoiceNumber: string };
        const secondBody = second.body as { invoiceNumber: string };
        expect(firstBody.invoiceNumber).not.toBe(secondBody.invoiceNumber);
      }
    });
  });

  // ---------------------------------------------------------------------
  // 6. Invoice cancellation
  // ---------------------------------------------------------------------
  describe('invoice cancellation', () => {
    it('reverses stock and khata on cancel; rejects an invalid transition with 400', async () => {
      const owner = await createUser();
      const businessId = await createBusiness(owner.id);
      const product = await createProduct(businessId, { currentStock: 10 });
      const customer = await createCustomer(businessId);

      const createRes = await request(app.getHttpServer())
        .post(`/businesses/${businessId}/invoices`)
        .set('Authorization', `Bearer ${owner.token}`)
        .send({
          customerId: customer.id,
          items: [{ productId: product.id, quantity: 3 }],
          paymentMethod: 'CREDIT',
        })
        .expect(201);

      const invoiceId = (createRes.body as { id: string }).id;

      const productRepo = dataSource.getRepository(Product);
      const afterSale = await productRepo.findOneBy({ id: product.id });
      expect(afterSale?.currentStock).toBe(7);

      await request(app.getHttpServer())
        .patch(`/businesses/${businessId}/invoices/${invoiceId}/status`)
        .set('Authorization', `Bearer ${owner.token}`)
        .send({ status: 'CANCELLED' })
        .expect(200);

      const afterCancel = await productRepo.findOneBy({ id: product.id });
      expect(afterCancel?.currentStock).toBe(10);

      const customerRepo = dataSource.getRepository(Customer);
      const reloadedCustomer = await customerRepo.findOneBy({
        id: customer.id,
      });
      expect(Number(reloadedCustomer?.outstanding ?? 0)).toBe(0);

      // CANCELLED is terminal — any further transition is invalid.
      await request(app.getHttpServer())
        .patch(`/businesses/${businessId}/invoices/${invoiceId}/status`)
        .set('Authorization', `Bearer ${owner.token}`)
        .send({ status: 'PAID' })
        .expect(400);
    });
  });

  // ---------------------------------------------------------------------
  // 7. Purchase stock lifecycle
  // ---------------------------------------------------------------------
  describe('purchase stock lifecycle', () => {
    it('no stock on ORDERED, stock on RECEIVED, reversed on cancel after RECEIVED', async () => {
      const owner = await createUser();
      const businessId = await createBusiness(owner.id);
      const product = await createProduct(businessId, { currentStock: 0 });
      const supplier = await createSupplier(businessId);

      const createRes = await request(app.getHttpServer())
        .post(`/businesses/${businessId}/purchases`)
        .set('Authorization', `Bearer ${owner.token}`)
        .send({
          supplierId: supplier.id,
          purchaseDate: new Date().toISOString().slice(0, 10),
          items: [{ productId: product.id, quantity: 5, unitCost: 10 }],
        })
        .expect(201);

      const purchaseId = (createRes.body as { id: string }).id;
      const productRepo = dataSource.getRepository(Product);

      expect(
        (await productRepo.findOneBy({ id: product.id }))?.currentStock,
      ).toBe(0);

      await request(app.getHttpServer())
        .patch(`/businesses/${businessId}/purchases/${purchaseId}/status`)
        .set('Authorization', `Bearer ${owner.token}`)
        .send({ status: 'RECEIVED' })
        .expect(200);

      expect(
        (await productRepo.findOneBy({ id: product.id }))?.currentStock,
      ).toBe(5);

      await request(app.getHttpServer())
        .patch(`/businesses/${businessId}/purchases/${purchaseId}/status`)
        .set('Authorization', `Bearer ${owner.token}`)
        .send({ status: 'CANCELLED' })
        .expect(200);

      expect(
        (await productRepo.findOneBy({ id: product.id }))?.currentStock,
      ).toBe(0);
    });
  });

  // ---------------------------------------------------------------------
  // 8. Purchase payments
  // ---------------------------------------------------------------------
  describe('purchase payments', () => {
    it('goes PARTIAL then PAID, rejects overpayment, rejects paymentStatus in the create body', async () => {
      const owner = await createUser();
      const businessId = await createBusiness(owner.id);
      const product = await createProduct(businessId);
      const supplier = await createSupplier(businessId);

      // paymentStatus is no longer an accepted field — forbidNonWhitelisted
      // should reject the request outright.
      await request(app.getHttpServer())
        .post(`/businesses/${businessId}/purchases`)
        .set('Authorization', `Bearer ${owner.token}`)
        .send({
          supplierId: supplier.id,
          purchaseDate: new Date().toISOString().slice(0, 10),
          items: [{ productId: product.id, quantity: 1, unitCost: 100 }],
          paymentStatus: 'PAID',
        })
        .expect(400);

      const createRes = await request(app.getHttpServer())
        .post(`/businesses/${businessId}/purchases`)
        .set('Authorization', `Bearer ${owner.token}`)
        .send({
          supplierId: supplier.id,
          purchaseDate: new Date().toISOString().slice(0, 10),
          items: [{ productId: product.id, quantity: 1, unitCost: 100 }],
        })
        .expect(201);

      const purchaseId = (createRes.body as { id: string }).id;

      await request(app.getHttpServer())
        .post(`/businesses/${businessId}/purchases/${purchaseId}/payments`)
        .set('Authorization', `Bearer ${owner.token}`)
        .send({ amount: 40 })
        // @Post(':id/payments') has no @HttpCode override, so it returns
        // the Nest POST default of 201 (it creates a payment record) —
        // 200 here was simply the wrong expectation, not a bug in the
        // endpoint.
        .expect(201)
        .expect((res) => {
          expect((res.body as { paymentStatus: string }).paymentStatus).toBe(
            'PARTIAL',
          );
        });

      // Overpayment: only 60 remains, 1000 should be rejected.
      await request(app.getHttpServer())
        .post(`/businesses/${businessId}/purchases/${purchaseId}/payments`)
        .set('Authorization', `Bearer ${owner.token}`)
        .send({ amount: 1000 })
        .expect(400);

      await request(app.getHttpServer())
        .post(`/businesses/${businessId}/purchases/${purchaseId}/payments`)
        .set('Authorization', `Bearer ${owner.token}`)
        .send({ amount: 60 })
        .expect(201)
        .expect((res) => {
          expect((res.body as { paymentStatus: string }).paymentStatus).toBe(
            'PAID',
          );
        });
    });
  });

  // ---------------------------------------------------------------------
  // 9. Server-controlled fields are rejected
  // ---------------------------------------------------------------------
  describe('server-controlled fields rejected', () => {
    it('rejects client-sent totals/currentStock/businessId via forbidNonWhitelisted', async () => {
      const owner = await createUser();
      const businessId = await createBusiness(owner.id);

      await request(app.getHttpServer())
        .post(`/businesses/${businessId}/products`)
        .set('Authorization', `Bearer ${owner.token}`)
        .send({
          name: 'Hack Attempt',
          businessId: 'not-the-real-business-id',
          currentStock: 999999,
        })
        .expect(400);

      const product = await createProduct(businessId);
      const supplier = await createSupplier(businessId);

      await request(app.getHttpServer())
        .post(`/businesses/${businessId}/purchases`)
        .set('Authorization', `Bearer ${owner.token}`)
        .send({
          supplierId: supplier.id,
          purchaseDate: new Date().toISOString().slice(0, 10),
          items: [{ productId: product.id, quantity: 1, unitCost: 10 }],
          total: 1, // client trying to override the server-computed total
        })
        .expect(400);
    });
  });

  // ---------------------------------------------------------------------
  // 10. Pagination
  // ---------------------------------------------------------------------
  describe('pagination', () => {
    it('caps limit at 100', async () => {
      const owner = await createUser();
      const businessId = await createBusiness(owner.id);

      await request(app.getHttpServer())
        .get(`/businesses/${businessId}/products?limit=500`)
        .set('Authorization', `Bearer ${owner.token}`)
        .expect(400);

      const res = await request(app.getHttpServer())
        .get(`/businesses/${businessId}/products?limit=50&page=1`)
        .set('Authorization', `Bearer ${owner.token}`)
        .expect(200);

      const body = res.body as { meta: unknown; data: unknown };
      expect(body.meta).toEqual(
        expect.objectContaining({ page: 1, limit: 50 }),
      );
      expect(Array.isArray(body.data)).toBe(true);
    });
  });
});
