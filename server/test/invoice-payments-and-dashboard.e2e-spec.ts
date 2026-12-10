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
import { Product } from '../src/product/entities/product.entity';
import { Customer } from '../src/customer/entities/customer.entity';
import jwtConfiguration from '../src/config/jwt.config';
import { truncateTestDataStandalone } from './utils/db-cleanup';

/**
 * Covers backend-gaps.md #19 (invoice creation with line items, server-
 * computed pricing/tax/totals, stock deduction + khata write, all one
 * transaction), #20 (Invoice.amountPaid/due/status), #21 (khata payment
 * referenceId -> invoice linkage), #22 (cancellation side effects), and the
 * dashboard aggregate endpoint (#13).
 */
describe('Invoices, payments, and the dashboard aggregate (e2e)', () => {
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

    // ENTERPRISE plan with unlimited (null) entitlements so invoice/product
    // creation in these tests never trips EntitlementGuard — same
    // convention as test/phase3-plans-entitlements.e2e-spec.ts.
    const planRepo = dataSource.getRepository(Plan);
    const entitlementRepo = dataSource.getRepository(PlanEntitlement);
    enterprisePlan =
      (await planRepo.findOne({ where: { type: PlanType.ENTERPRISE } })) ??
      (await planRepo.save(
        planRepo.create({
          type: PlanType.ENTERPRISE,
          name: PlanType.ENTERPRISE,
          priceMonthly: 0,
          priceYearly: 0,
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

  /** A fresh owner + business + unlimited ENTERPRISE subscription. */
  async function createOwnerWithBusiness(): Promise<{
    accessToken: string;
    businessId: string;
  }> {
    const userRepo = dataSource.getRepository(User);
    const user = await userRepo.save(
      userRepo.create({
        email: `invoice-e2e-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`,
        fullName: 'Invoice E2E Owner',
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

    const business = await dataSource.getRepository(Business).save(
      dataSource.getRepository(Business).create({
        accountId: user.id,
        name: 'Invoice E2E Business',
      }),
    );

    return { accessToken: await mintAccessToken(user.id), businessId: business.id };
  }

  async function createProduct(
    accessToken: string,
    businessId: string,
    overrides: Partial<{
      name: string;
      sellingPrice: number;
      taxRate: number;
      currentStock: number;
      minStock: number;
    }> = {},
  ): Promise<{ id: string }> {
    const res = await request(app.getHttpServer())
      .post(`/businesses/${businessId}/products`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        name: overrides.name ?? 'Test Widget',
        sellingPrice: overrides.sellingPrice ?? 100,
        taxRate: overrides.taxRate ?? 10,
        currentStock: overrides.currentStock ?? 50,
        minStock: overrides.minStock ?? 0,
      })
      .expect(201);
    return res.body as { id: string };
  }

  async function createCustomer(
    accessToken: string,
    businessId: string,
  ): Promise<{ id: string }> {
    const res = await request(app.getHttpServer())
      .post(`/businesses/${businessId}/customers`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ name: 'Test Customer' })
      .expect(201);
    return res.body as { id: string };
  }

  it('creates a CASH invoice: server-computed pricing/tax/total, stock deducted, status PAID with amountPaid = total', async () => {
    const { accessToken, businessId } = await createOwnerWithBusiness();
    const product = await createProduct(accessToken, businessId, {
      sellingPrice: 100,
      taxRate: 10,
      currentStock: 20,
    });

    const res = await request(app.getHttpServer())
      .post(`/businesses/${businessId}/invoices`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        paymentMethod: 'CASH',
        items: [{ productId: product.id, quantity: 3 }],
      })
      .expect(201);

    const body = res.body as {
      subtotal: number;
      taxAmount: number;
      total: number;
      status: string;
      amountPaid: number;
      due: number;
      items: { quantity: number; unitPrice: number }[];
    };

    // 3 * 100 = 300 subtotal; 10% tax = 30; total = 330. Server-computed
    // from the Product record — the request never sent a unit price.
    expect(body.subtotal).toBe(300);
    expect(body.taxAmount).toBe(30);
    expect(body.total).toBe(330);
    expect(body.status).toBe('PAID');
    expect(body.amountPaid).toBe(330);
    expect(body.due).toBe(0);
    expect(body.items).toHaveLength(1);
    expect(body.items[0].quantity).toBe(3);
    expect(body.items[0].unitPrice).toBe(100);

    const productRepo = dataSource.getRepository(Product);
    const updatedProduct = await productRepo.findOneByOrFail({ id: product.id });
    expect(updatedProduct.currentStock).toBe(17); // 20 - 3
  });

  it('creates a CREDIT invoice: ISSUED with amountPaid = 0, writes a khata credit-sale entry, increases customer.outstanding', async () => {
    const { accessToken, businessId } = await createOwnerWithBusiness();
    const product = await createProduct(accessToken, businessId, {
      sellingPrice: 50,
      taxRate: 0,
      currentStock: 10,
    });
    const customer = await createCustomer(accessToken, businessId);

    const res = await request(app.getHttpServer())
      .post(`/businesses/${businessId}/invoices`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        paymentMethod: 'CREDIT',
        customerId: customer.id,
        items: [{ productId: product.id, quantity: 2 }],
      })
      .expect(201);

    const body = res.body as {
      total: number;
      status: string;
      amountPaid: number;
      due: number;
    };
    expect(body.total).toBe(100);
    expect(body.status).toBe('ISSUED');
    expect(body.amountPaid).toBe(0);
    expect(body.due).toBe(100);

    const customerRow = await dataSource
      .getRepository(Customer)
      .findOneByOrFail({ id: customer.id });
    expect(Number(customerRow.outstanding)).toBe(100);
  });

  it('rejects a CREDIT invoice with no customerId, and rejects a line that exceeds available stock', async () => {
    const { accessToken, businessId } = await createOwnerWithBusiness();
    const product = await createProduct(accessToken, businessId, {
      currentStock: 1,
    });

    await request(app.getHttpServer())
      .post(`/businesses/${businessId}/invoices`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        paymentMethod: 'CREDIT',
        items: [{ productId: product.id, quantity: 1 }],
      })
      .expect(400);

    await request(app.getHttpServer())
      .post(`/businesses/${businessId}/invoices`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        paymentMethod: 'CASH',
        items: [{ productId: product.id, quantity: 2 }], // only 1 in stock
      })
      .expect(400);

    // The failed attempt above must not have partially deducted stock.
    const productRow = await dataSource
      .getRepository(Product)
      .findOneByOrFail({ id: product.id });
    expect(productRow.currentStock).toBe(1);
  });

  it('khata payment with referenceId = invoice id applies to that invoice (PARTIALLY_PAID -> PAID), and rejects overpayment', async () => {
    const { accessToken, businessId } = await createOwnerWithBusiness();
    const product = await createProduct(accessToken, businessId, {
      sellingPrice: 200,
      taxRate: 0,
    });
    const customer = await createCustomer(accessToken, businessId);

    const invoiceRes = await request(app.getHttpServer())
      .post(`/businesses/${businessId}/invoices`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        paymentMethod: 'CREDIT',
        customerId: customer.id,
        items: [{ productId: product.id, quantity: 1 }], // total = 200
      })
      .expect(201);
    const invoiceId = (invoiceRes.body as { id: string }).id;

    // Partial payment of 120 of 200.
    await request(app.getHttpServer())
      .post(`/businesses/${businessId}/customers/${customer.id}/khata/payment`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ amount: 120, referenceId: invoiceId })
      .expect(201);

    let invoice = (
      await request(app.getHttpServer())
        .get(`/businesses/${businessId}/invoices/${invoiceId}`)
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200)
    ).body as { amountPaid: number; due: number; status: string };
    expect(invoice.amountPaid).toBe(120);
    expect(invoice.due).toBe(80);
    expect(invoice.status).toBe('PARTIALLY_PAID');

    // Overpayment beyond what's due (80) is rejected.
    await request(app.getHttpServer())
      .post(`/businesses/${businessId}/customers/${customer.id}/khata/payment`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ amount: 100, referenceId: invoiceId })
      .expect(400);

    // Paying exactly what's left (80) settles it.
    await request(app.getHttpServer())
      .post(`/businesses/${businessId}/customers/${customer.id}/khata/payment`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ amount: 80, referenceId: invoiceId })
      .expect(201);

    invoice = (
      await request(app.getHttpServer())
        .get(`/businesses/${businessId}/invoices/${invoiceId}`)
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200)
    ).body as { amountPaid: number; due: number; status: string };
    expect(invoice.amountPaid).toBe(200);
    expect(invoice.due).toBe(0);
    expect(invoice.status).toBe('PAID');

    // Already PAID in full — any further payment against it is rejected.
    await request(app.getHttpServer())
      .post(`/businesses/${businessId}/customers/${customer.id}/khata/payment`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ amount: 1, referenceId: invoiceId })
      .expect(400);
  });

  it('a khata payment whose referenceId does not resolve to an invoice is recorded as a plain khata entry (no invoice side effects)', async () => {
    const { accessToken, businessId } = await createOwnerWithBusiness();
    const customer = await createCustomer(accessToken, businessId);

    await request(app.getHttpServer())
      .post(`/businesses/${businessId}/customers/${customer.id}/khata/payment`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ amount: 50, notes: 'Walk-in payment, no invoice' })
      .expect(201);

    const customerRow = await dataSource
      .getRepository(Customer)
      .findOneByOrFail({ id: customer.id });
    expect(Number(customerRow.outstanding)).toBe(-50); // overpaid/credit balance, but recorded
  });

  it('cancelling a CREDIT invoice restocks every line and reverses the unpaid khata balance', async () => {
    const { accessToken, businessId } = await createOwnerWithBusiness();
    const product = await createProduct(accessToken, businessId, {
      sellingPrice: 100,
      taxRate: 0,
      currentStock: 10,
    });
    const customer = await createCustomer(accessToken, businessId);

    const invoiceRes = await request(app.getHttpServer())
      .post(`/businesses/${businessId}/invoices`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        paymentMethod: 'CREDIT',
        customerId: customer.id,
        items: [{ productId: product.id, quantity: 4 }], // total = 400
      })
      .expect(201);
    const invoiceId = (invoiceRes.body as { id: string }).id;

    let productRow = await dataSource
      .getRepository(Product)
      .findOneByOrFail({ id: product.id });
    expect(productRow.currentStock).toBe(6); // 10 - 4

    let customerRow = await dataSource
      .getRepository(Customer)
      .findOneByOrFail({ id: customer.id });
    expect(Number(customerRow.outstanding)).toBe(400);

    await request(app.getHttpServer())
      .patch(`/businesses/${businessId}/invoices/${invoiceId}/status`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ status: 'CANCELLED' })
      .expect(200);

    productRow = await dataSource
      .getRepository(Product)
      .findOneByOrFail({ id: product.id });
    expect(productRow.currentStock).toBe(10); // fully restocked

    customerRow = await dataSource
      .getRepository(Customer)
      .findOneByOrFail({ id: customer.id });
    expect(Number(customerRow.outstanding)).toBe(0); // reversed
  });

  it('GET /businesses/:businessId/dashboard returns the aggregate shape with correct sales/needsAttention/recentInvoices', async () => {
    const { accessToken, businessId } = await createOwnerWithBusiness();
    const product = await createProduct(accessToken, businessId, {
      sellingPrice: 100,
      taxRate: 0,
      currentStock: 1, // will become out-of-stock after this sale
      minStock: 5,
    });

    const invoiceRes = await request(app.getHttpServer())
      .post(`/businesses/${businessId}/invoices`)
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        paymentMethod: 'CASH',
        items: [{ productId: product.id, quantity: 1 }],
      })
      .expect(201);
    const invoiceId = (invoiceRes.body as { id: string }).id;

    const res = await request(app.getHttpServer())
      .get(`/businesses/${businessId}/dashboard`)
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    const body = res.body as {
      range: { from: string; to: string };
      sales: { total: number; previousTotal: number; changePercent: number };
      cashVsCredit: { cash: number; credit: number };
      receivables: { total: number };
      payables: { total: number };
      salesTrend: { date: string; total: number; previousTotal: number }[];
      needsAttention: {
        lowStockCount: number;
        outOfStockCount: number;
        overdueCustomerCreditCount: number;
        unpaidSupplierPurchasesCount: number;
        draftInvoicesCount: number;
      };
      recentInvoices: { id: string; total: number }[];
      topProducts: { productId: string; unitsSold: number; revenue: number }[];
    };

    expect(body.sales.total).toBe(100);
    expect(body.cashVsCredit.cash).toBe(100);
    expect(body.cashVsCredit.credit).toBe(0);
    expect(body.needsAttention.outOfStockCount).toBe(1);
    expect(body.salesTrend).toHaveLength(30);
    expect(body.recentInvoices.some((inv) => inv.id === invoiceId)).toBe(true);
    expect(body.topProducts[0]).toMatchObject({
      productId: product.id,
      unitsSold: 1,
      revenue: 100,
    });
  });

  it('rejects `from` after `to` with 400', async () => {
    const { accessToken, businessId } = await createOwnerWithBusiness();

    await request(app.getHttpServer())
      .get(`/businesses/${businessId}/dashboard`)
      .query({ from: '2026-12-31T00:00:00.000Z', to: '2026-01-01T00:00:00.000Z' })
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(400);
  });
});
