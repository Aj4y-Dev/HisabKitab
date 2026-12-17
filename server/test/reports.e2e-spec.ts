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
import { Business } from '../src/businesses/entities/business.entity';
import { Product } from '../src/product/entities/product.entity';
import { Customer } from '../src/customer/entities/customer.entity';
import { Supplier } from '../src/supplier/entities/supplier.entity';
import {
  Invoice,
  InvoiceStatus,
  PaymentMethod,
} from '../src/invoice/entities/invoice.entity';
import { InvoiceItem } from '../src/invoice-item/entities/invoice-item.entity';
import { Purchase } from '../src/purchase/entities/purchase.entity';
import { PurchaseItem } from '../src/purchase-item/entities/purchase-item.entity';
import { Expense } from '../src/expense/entities/expense.entity';
import { Family, PrivacyMode } from '../src/families/entities/family.entity';
import {
  FamilyMember,
  FamilyMemberRole,
} from '../src/family-members/entities/family-member.entity';
import { FamilyIncome } from '../src/family-income/entities/family-income.entity';
import { FamilyExpense } from '../src/family-expense/entities/family-expense.entity';
import { Budget, BudgetPeriod } from '../src/budget/entities/budget.entity';
import { Loan, LoanStatus } from '../src/loan/entities/loan.entity';
import { Staff, StaffStatus } from '../src/staff/entities/staff.entity';
import { Permission } from '../src/permissions/entities/permission.entity';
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
import { truncateTestDataStandalone } from './utils/db-cleanup';

/**
 * backend-gaps.md #24: every reports aggregate endpoint, checked
 * against precisely known seeded data rather than just "200 OK" —
 * each expected number below is hand-computed from the fixture.
 */
describe('Reports aggregates (e2e)', () => {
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

  async function createUser(label: string): Promise<User> {
    return dataSource.getRepository(User).save(
      dataSource.getRepository(User).create({
        email: `${label}-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`,
        fullName: label,
        passwordHash: await bcrypt.hash('Test1234!', 10),
        isVerified: true,
        isActive: true,
        registrationStatus: RegistrationStatus.COMPLETED,
      }),
    );
  }

  async function giveSubscription(userId: string): Promise<void> {
    await dataSource.getRepository(Subscription).save(
      dataSource.getRepository(Subscription).create({
        accountId: userId,
        planId: enterprisePlan.id,
        billingCycle: BillingCycle.MONTHLY,
        status: SubscriptionStatus.ACTIVE,
        startsAt: new Date(),
        expiresAt: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
      }),
    );
  }

  const today = new Date();
  const isoDay = (d: Date) => d.toISOString().slice(0, 10);
  const farPast = isoDay(new Date(today.getTime() - 5 * 24 * 60 * 60 * 1000));
  const farFuture = isoDay(new Date(today.getTime() + 24 * 60 * 60 * 1000));

  // ── Business reports fixture ─────────────────────────────────────

  async function buildBusinessFixture() {
    const owner = await createUser('ReportsBizOwner');
    await giveSubscription(owner.id);
    const business = await dataSource.getRepository(Business).save(
      dataSource.getRepository(Business).create({
        accountId: owner.id,
        name: 'Reports E2E Business',
      }),
    );

    const productRepo = dataSource.getRepository(Product);
    const widget = await productRepo.save(
      productRepo.create({ businessId: business.id, name: 'Widget' }),
    );
    const gadget = await productRepo.save(
      productRepo.create({ businessId: business.id, name: 'Gadget' }),
    );
    // Never sold or purchased — proves a zero-sales product still
    // appears in product-performance as the ultimate slow mover.
    const untouched = await productRepo.save(
      productRepo.create({ businessId: business.id, name: 'Untouched' }),
    );

    const customer = await dataSource.getRepository(Customer).save(
      dataSource.getRepository(Customer).create({
        businessId: business.id,
        name: 'Reports Customer',
      }),
    );
    const supplier = await dataSource.getRepository(Supplier).save(
      dataSource.getRepository(Supplier).create({
        businessId: business.id,
        name: 'Reports Supplier',
        outstanding: 75,
      }),
    );

    // Average cost: Widget @10/unit, Gadget @20/unit.
    const purchase = await dataSource.getRepository(Purchase).save(
      dataSource.getRepository(Purchase).create({
        businessId: business.id,
        supplierId: supplier.id,
        purchaseDate: today,
        subtotal: 110,
        total: 110,
      }),
    );
    await dataSource.getRepository(PurchaseItem).save([
      dataSource.getRepository(PurchaseItem).create({
        purchaseId: purchase.id,
        productId: widget.id,
        quantity: 5,
        unitCost: 10,
        lineTotal: 50,
      }),
      dataSource.getRepository(PurchaseItem).create({
        purchaseId: purchase.id,
        productId: gadget.id,
        quantity: 3,
        unitCost: 20,
        lineTotal: 60,
      }),
    ]);

    // Cash sale: 2 Widgets @50 = 100.
    const cashInvoice = await dataSource.getRepository(Invoice).save(
      dataSource.getRepository(Invoice).create({
        businessId: business.id,
        invoiceNumber: 'CASH-001',
        subtotal: 100,
        total: 100,
        paymentMethod: PaymentMethod.CASH,
        createdBy: owner.id,
      }),
    );
    await dataSource.getRepository(InvoiceItem).save(
      dataSource.getRepository(InvoiceItem).create({
        invoiceId: cashInvoice.id,
        productId: widget.id,
        quantity: 2,
        unitPrice: 50,
        lineTotal: 100,
      }),
    );

    // Credit sale: 4 Gadgets @50 = 200, 50 paid so far -> 150 outstanding.
    const creditInvoice = await dataSource.getRepository(Invoice).save(
      dataSource.getRepository(Invoice).create({
        businessId: business.id,
        customerId: customer.id,
        invoiceNumber: 'CREDIT-001',
        subtotal: 200,
        total: 200,
        amountPaid: 50,
        paymentMethod: PaymentMethod.CREDIT,
        createdBy: owner.id,
      }),
    );
    await dataSource.getRepository(InvoiceItem).save(
      dataSource.getRepository(InvoiceItem).create({
        invoiceId: creditInvoice.id,
        productId: gadget.id,
        quantity: 4,
        unitPrice: 50,
        lineTotal: 200,
      }),
    );

    // A DRAFT invoice — must be excluded from every sales/profit figure.
    const draftInvoice = await dataSource.getRepository(Invoice).save(
      dataSource.getRepository(Invoice).create({
        businessId: business.id,
        invoiceNumber: 'DRAFT-001',
        subtotal: 999,
        total: 999,
        paymentMethod: PaymentMethod.CASH,
        status: InvoiceStatus.DRAFT,
        createdBy: owner.id,
      }),
    );

    await dataSource.getRepository(Expense).save([
      dataSource.getRepository(Expense).create({
        businessId: business.id,
        category: 'Rent',
        amount: 30,
        date: today,
        createdBy: owner.id,
      }),
      dataSource.getRepository(Expense).create({
        businessId: business.id,
        category: 'Utilities',
        amount: 20,
        date: today,
        createdBy: owner.id,
      }),
    ]);

    return {
      owner,
      business,
      widget,
      gadget,
      untouched,
      customer,
      supplier,
      cashInvoice,
      creditInvoice,
      draftInvoice,
      ownerToken: await mintAccessToken(owner.id),
    };
  }

  it('GET reports/sales-summary: one bucket with cash/credit/total/count exactly matching the fixture, draft excluded', async () => {
    const f = await buildBusinessFixture();
    const res = await request(app.getHttpServer())
      .get(`/businesses/${f.business.id}/reports/sales-summary`)
      .query({ from: farPast, to: farFuture, groupBy: 'month' })
      .set('Authorization', `Bearer ${f.ownerToken}`)
      .expect(200);

    const body = res.body as {
      buckets: Array<{
        cash: number;
        credit: number;
        total: number;
        invoiceCount: number;
      }>;
    };
    expect(body.buckets).toHaveLength(1);
    expect(body.buckets[0]).toMatchObject({
      cash: 100,
      credit: 200,
      total: 300,
      invoiceCount: 2,
    });
  });

  it('GET reports/product-performance: units/revenue per product, zero-sold product included as the slowest mover', async () => {
    const f = await buildBusinessFixture();
    const res = await request(app.getHttpServer())
      .get(`/businesses/${f.business.id}/reports/product-performance`)
      .set('Authorization', `Bearer ${f.ownerToken}`)
      .expect(200);

    const body = res.body as {
      products: Array<{
        productId: string;
        unitsSold: number;
        revenue: number;
      }>;
      topMovers: Array<{ productId: string }>;
      slowMovers: Array<{ productId: string }>;
    };
    const byId = new Map(body.products.map((p) => [p.productId, p]));
    expect(byId.get(f.widget.id)).toMatchObject({ unitsSold: 2, revenue: 100 });
    expect(byId.get(f.gadget.id)).toMatchObject({ unitsSold: 4, revenue: 200 });
    expect(byId.get(f.untouched.id)).toMatchObject({
      unitsSold: 0,
      revenue: 0,
    });

    expect(body.topMovers[0].productId).toBe(f.gadget.id);
    expect(body.slowMovers[0].productId).toBe(f.untouched.id);
  });

  it('GET reports/profit-estimate: revenue - COGS (by average purchase cost) - expenses', async () => {
    const f = await buildBusinessFixture();
    const res = await request(app.getHttpServer())
      .get(`/businesses/${f.business.id}/reports/profit-estimate`)
      .set('Authorization', `Bearer ${f.ownerToken}`)
      .expect(200);

    // revenue = 100 + 200 = 300 (draft's 999 excluded)
    // cogs = widget 2*10 + gadget 4*20 = 20 + 80 = 100
    // expenses = 30 + 20 = 50
    // profit = 300 - 100 - 50 = 150
    expect(res.body).toMatchObject({
      revenue: 300,
      cogs: 100,
      expenses: 50,
      profit: 150,
    });
  });

  it("GET reports/receivables-aging: the credit invoice's outstanding balance lands in the current (0-30 day) bucket", async () => {
    const f = await buildBusinessFixture();
    const res = await request(app.getHttpServer())
      .get(`/businesses/${f.business.id}/reports/receivables-aging`)
      .set('Authorization', `Bearer ${f.ownerToken}`)
      .expect(200);

    const body = res.body as {
      customers: Array<{
        customerId: string;
        current: number;
        days31To60: number;
        days61To90: number;
        days90Plus: number;
        total: number;
      }>;
      totals: { total: number };
    };
    expect(body.customers).toHaveLength(1);
    expect(body.customers[0]).toMatchObject({
      customerId: f.customer.id,
      current: 150,
      days31To60: 0,
      days61To90: 0,
      days90Plus: 0,
      total: 150,
    });
    expect(body.totals.total).toBe(150);
  });

  it('GET reports/payables-by-supplier reflects Supplier.outstanding directly', async () => {
    const f = await buildBusinessFixture();
    const res = await request(app.getHttpServer())
      .get(`/businesses/${f.business.id}/reports/payables-by-supplier`)
      .set('Authorization', `Bearer ${f.ownerToken}`)
      .expect(200);

    expect(res.body).toMatchObject({
      suppliers: [
        {
          supplierId: f.supplier.id,
          supplierName: 'Reports Supplier',
          outstanding: 75,
        },
      ],
      total: 75,
    });
  });

  it('GET reports/expenses-by-category sums per category', async () => {
    const f = await buildBusinessFixture();
    const res = await request(app.getHttpServer())
      .get(`/businesses/${f.business.id}/reports/expenses-by-category`)
      .set('Authorization', `Bearer ${f.ownerToken}`)
      .expect(200);

    const categories = (
      res.body as { categories: Array<{ category: string; total: number }> }
    ).categories;
    expect(categories).toEqual(
      expect.arrayContaining([
        { category: 'Rent', total: 30 },
        { category: 'Utilities', total: 20 },
      ]),
    );
  });

  // ── Family reports fixture ───────────────────────────────────────

  async function buildFamilyFixture() {
    const owner = await createUser('ReportsFamOwner');
    await giveSubscription(owner.id);
    const adult1User = await createUser('ReportsFamAdult1');
    const adult2User = await createUser('ReportsFamAdult2');
    const childUser = await createUser('ReportsFamChild');

    const family = await dataSource.getRepository(Family).save(
      dataSource.getRepository(Family).create({
        accountId: owner.id,
        name: 'Reports E2E Family',
        privacyMode: PrivacyMode.PRIVATE,
      }),
    );

    const memberRepo = dataSource.getRepository(FamilyMember);
    const adult1 = await memberRepo.save(
      memberRepo.create({
        family_id: family.id,
        account_id: adult1User.id,
        name: 'Adult One',
        role: FamilyMemberRole.ADULT,
      }),
    );
    const adult2 = await memberRepo.save(
      memberRepo.create({
        family_id: family.id,
        account_id: adult2User.id,
        name: 'Adult Two',
        role: FamilyMemberRole.ADULT,
      }),
    );
    const child = await memberRepo.save(
      memberRepo.create({
        family_id: family.id,
        account_id: childUser.id,
        name: 'Kiddo',
        role: FamilyMemberRole.CHILD,
      }),
    );

    await dataSource.getRepository(FamilyIncome).save([
      dataSource.getRepository(FamilyIncome).create({
        familyId: family.id,
        memberId: adult1.id,
        source: 'Salary',
        amount: 1000,
        date: today,
      }),
      dataSource.getRepository(FamilyIncome).create({
        familyId: family.id,
        memberId: adult2.id,
        source: 'Salary',
        amount: 2000,
        date: today,
      }),
      dataSource.getRepository(FamilyIncome).create({
        familyId: family.id,
        memberId: adult1.id,
        source: 'Bonus',
        amount: 500,
        date: today,
      }),
    ]);

    await dataSource.getRepository(FamilyExpense).save([
      dataSource.getRepository(FamilyExpense).create({
        familyId: family.id,
        memberId: adult1.id,
        category: 'Groceries',
        amount: 100,
        date: today,
        isShared: true,
      }),
      dataSource.getRepository(FamilyExpense).create({
        familyId: family.id,
        memberId: adult2.id,
        category: 'Personal',
        amount: 50,
        date: today,
        isShared: false,
      }),
    ]);

    const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);
    await dataSource.getRepository(Budget).save(
      dataSource.getRepository(Budget).create({
        familyId: family.id,
        memberId: null,
        category: 'Groceries',
        limitAmount: 200,
        period: BudgetPeriod.MONTHLY,
        startDate: monthStart,
      }),
    );

    await dataSource.getRepository(Loan).save([
      dataSource.getRepository(Loan).create({
        familyId: family.id,
        memberId: adult1.id,
        type: 'Personal',
        lender: 'Bank A',
        principal: 1000,
        remaining: 800,
        status: LoanStatus.ACTIVE,
      }),
      dataSource.getRepository(Loan).create({
        familyId: family.id,
        memberId: adult2.id,
        type: 'Personal',
        lender: 'Bank B',
        principal: 500,
        remaining: 500,
        status: LoanStatus.ACTIVE,
      }),
    ]);

    return {
      owner,
      family,
      adult1,
      adult2,
      child,
      ownerToken: await mintAccessToken(owner.id),
      adult1Token: await mintAccessToken(adult1User.id),
      childToken: await mintAccessToken(childUser.id),
    };
  }

  it('GET families/:id/reports/monthly-summary: admin sees the true household total; an adult under PRIVATE mode sees only their own income; a child sees nothing', async () => {
    const f = await buildFamilyFixture();

    const adminRes = await request(app.getHttpServer())
      .get(`/families/${f.family.id}/reports/monthly-summary`)
      .set('Authorization', `Bearer ${f.ownerToken}`)
      .expect(200);
    const adminMonths = (
      adminRes.body as {
        months: Array<{ income: number; expenses: number; net: number }>;
      }
    ).months;
    expect(adminMonths).toHaveLength(1);
    expect(adminMonths[0]).toMatchObject({
      income: 3500,
      expenses: 150,
      net: 3350,
    });

    const adultRes = await request(app.getHttpServer())
      .get(`/families/${f.family.id}/reports/monthly-summary`)
      .set('Authorization', `Bearer ${f.adult1Token}`)
      .expect(200);
    const adultMonths = (
      adultRes.body as { months: Array<{ income: number; expenses: number }> }
    ).months;
    // Adult1's own income (1000+500=1500) only — PRIVATE mode means the
    // total can't include Adult2's hidden amount. Expenses: the shared
    // Groceries row (100) but not Adult2's personal one.
    expect(adultMonths[0]).toMatchObject({ income: 1500, expenses: 100 });

    const childRes = await request(app.getHttpServer())
      .get(`/families/${f.family.id}/reports/monthly-summary`)
      .set('Authorization', `Bearer ${f.childToken}`)
      .expect(200);
    expect(childRes.body).toEqual({ months: [] });
  });

  it('GET families/:id/reports/income: bySource is the full household total for anyone non-child; byMember redacts another member under PRIVATE', async () => {
    const f = await buildFamilyFixture();

    const adminRes = await request(app.getHttpServer())
      .get(`/families/${f.family.id}/reports/income`)
      .set('Authorization', `Bearer ${f.ownerToken}`)
      .expect(200);
    const adminBody = adminRes.body as {
      bySource: Array<{ source: string; total: number }>;
      byMember: Array<{
        memberId: string;
        total: number | null;
        totalHidden: boolean;
      }>;
    };
    expect(adminBody.bySource).toEqual(
      expect.arrayContaining([
        { source: 'Salary', total: 3000 },
        { source: 'Bonus', total: 500 },
      ]),
    );
    const adminByMember = new Map(
      adminBody.byMember.map((m) => [m.memberId, m]),
    );
    expect(adminByMember.get(f.adult1.id)).toMatchObject({
      total: 1500,
      totalHidden: false,
    });
    expect(adminByMember.get(f.adult2.id)).toMatchObject({
      total: 2000,
      totalHidden: false,
    });

    const adultRes = await request(app.getHttpServer())
      .get(`/families/${f.family.id}/reports/income`)
      .set('Authorization', `Bearer ${f.adult1Token}`)
      .expect(200);
    const adultBody = adultRes.body as {
      bySource: Array<{ source: string; total: number }>;
      byMember: Array<{
        memberId: string;
        total: number | null;
        totalHidden: boolean;
      }>;
    };
    // Household-level bySource total is unaffected by PRIVATE mode.
    expect(adultBody.bySource).toEqual(
      expect.arrayContaining([
        { source: 'Salary', total: 3000 },
        { source: 'Bonus', total: 500 },
      ]),
    );
    const adultByMember = new Map(
      adultBody.byMember.map((m) => [m.memberId, m]),
    );
    expect(adultByMember.get(f.adult1.id)).toMatchObject({
      total: 1500,
      totalHidden: false,
    });
    expect(adultByMember.get(f.adult2.id)).toMatchObject({
      total: null,
      totalHidden: true,
    });

    const childRes = await request(app.getHttpServer())
      .get(`/families/${f.family.id}/reports/income`)
      .set('Authorization', `Bearer ${f.childToken}`)
      .expect(200);
    expect(childRes.body).toEqual({ bySource: [], byMember: [] });
  });

  it('GET families/:id/reports/expenses-by-category: adult sees shared + own only, child sees none', async () => {
    const f = await buildFamilyFixture();

    const adminRes = await request(app.getHttpServer())
      .get(`/families/${f.family.id}/reports/expenses-by-category`)
      .set('Authorization', `Bearer ${f.ownerToken}`)
      .expect(200);
    expect(
      (
        adminRes.body as {
          categories: Array<{ category: string; total: number }>;
        }
      ).categories,
    ).toEqual(
      expect.arrayContaining([
        { category: 'Groceries', total: 100 },
        { category: 'Personal', total: 50 },
      ]),
    );

    const adultRes = await request(app.getHttpServer())
      .get(`/families/${f.family.id}/reports/expenses-by-category`)
      .set('Authorization', `Bearer ${f.adult1Token}`)
      .expect(200);
    const adultCategories = (
      adultRes.body as {
        categories: Array<{ category: string; total: number }>;
      }
    ).categories;
    expect(adultCategories).toEqual([{ category: 'Groceries', total: 100 }]);

    const childRes = await request(app.getHttpServer())
      .get(`/families/${f.family.id}/reports/expenses-by-category`)
      .set('Authorization', `Bearer ${f.childToken}`)
      .expect(200);
    expect(childRes.body).toEqual({ categories: [] });
  });

  it('GET families/:id/reports/budget-vs-actual: the family-wide Groceries budget shows the true spend regardless of who asks', async () => {
    const f = await buildFamilyFixture();

    for (const token of [f.ownerToken, f.adult1Token]) {
      const res = await request(app.getHttpServer())
        .get(`/families/${f.family.id}/reports/budget-vs-actual`)
        .set('Authorization', `Bearer ${token}`)
        .expect(200);
      const budgets = (
        res.body as {
          budgets: Array<{
            category: string;
            limitAmount: number;
            spent: number;
            remaining: number;
          }>;
        }
      ).budgets;
      expect(budgets).toHaveLength(1);
      expect(budgets[0]).toMatchObject({
        category: 'Groceries',
        limitAmount: 200,
        spent: 100,
        remaining: 100,
      });
    }

    const childRes = await request(app.getHttpServer())
      .get(`/families/${f.family.id}/reports/budget-vs-actual`)
      .set('Authorization', `Bearer ${f.childToken}`)
      .expect(200);
    expect(childRes.body).toEqual({ budgets: [] });
  });

  it('GET families/:id/reports/debt-overview: admin sees every loan, an adult sees only their own, a child sees none', async () => {
    const f = await buildFamilyFixture();

    const adminRes = await request(app.getHttpServer())
      .get(`/families/${f.family.id}/reports/debt-overview`)
      .set('Authorization', `Bearer ${f.ownerToken}`)
      .expect(200);
    expect(adminRes.body).toMatchObject({
      totalPrincipal: 1500,
      totalRemaining: 1300,
    });

    const adultRes = await request(app.getHttpServer())
      .get(`/families/${f.family.id}/reports/debt-overview`)
      .set('Authorization', `Bearer ${f.adult1Token}`)
      .expect(200);
    const adultBody = adultRes.body as {
      loans: Array<{ lender: string | null }>;
      totalPrincipal: number;
      totalRemaining: number;
    };
    expect(adultBody.loans).toHaveLength(1);
    expect(adultBody.loans[0].lender).toBe('Bank A');
    expect(adultBody).toMatchObject({
      totalPrincipal: 1000,
      totalRemaining: 800,
    });

    const childRes = await request(app.getHttpServer())
      .get(`/families/${f.family.id}/reports/debt-overview`)
      .set('Authorization', `Bearer ${f.childToken}`)
      .expect(200);
    expect(childRes.body).toEqual({
      loans: [],
      totalPrincipal: 0,
      totalRemaining: 0,
    });
  });

  it('403s a business report route for a staff member without reports:view', async () => {
    const f = await buildBusinessFixture();
    const staffUser = await createUser('ReportsStaffNoPerm');
    const staffToken = await mintAccessToken(staffUser.id);
    await dataSource.getRepository(Staff).save(
      dataSource.getRepository(Staff).create({
        businessId: f.business.id,
        accountId: staffUser.id,
        name: 'No Reports Staff',
        status: StaffStatus.ACTIVE,
      }),
    );

    await request(app.getHttpServer())
      .get(`/businesses/${f.business.id}/reports/sales-summary`)
      .set('Authorization', `Bearer ${staffToken}`)
      .expect(403);
  });

  it('a staff member granted reports:view can use sales-summary but still gets 403 on the OWNER/ADMIN-only profit-estimate', async () => {
    const f = await buildBusinessFixture();
    const staffUser = await createUser('ReportsStaffViewOnly');
    const staffToken = await mintAccessToken(staffUser.id);
    const staff = await dataSource.getRepository(Staff).save(
      dataSource.getRepository(Staff).create({
        businessId: f.business.id,
        accountId: staffUser.id,
        name: 'Reports-View Staff',
        status: StaffStatus.ACTIVE,
      }),
    );
    await dataSource.getRepository(Permission).save(
      dataSource.getRepository(Permission).create({
        staffId: staff.id,
        resource: 'reports',
        action: 'view',
        granted: true,
      }),
    );

    await request(app.getHttpServer())
      .get(`/businesses/${f.business.id}/reports/sales-summary`)
      .set('Authorization', `Bearer ${staffToken}`)
      .expect(200);

    await request(app.getHttpServer())
      .get(`/businesses/${f.business.id}/reports/profit-estimate`)
      .set('Authorization', `Bearer ${staffToken}`)
      .expect(403);
  });
});
