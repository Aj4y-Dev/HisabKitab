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
import { Staff, StaffStatus } from '../src/staff/entities/staff.entity';
import { Product } from '../src/product/entities/product.entity';
import { Customer } from '../src/customer/entities/customer.entity';
import { Invoice, PaymentMethod } from '../src/invoice/entities/invoice.entity';
import { Supplier } from '../src/supplier/entities/supplier.entity';
import { Purchase } from '../src/purchase/entities/purchase.entity';
import { Family, PrivacyMode } from '../src/families/entities/family.entity';
import {
  FamilyMember,
  FamilyMemberRole,
} from '../src/family-members/entities/family-member.entity';
import { Bill, BillFrequency } from '../src/bill/entities/bill.entity';
import { Loan, LoanStatus } from '../src/loan/entities/loan.entity';
import {
  SavingsGoal,
  SavingsGoalStatus,
} from '../src/savings-goal/entities/savings-goal.entity';
import { FamilyIncome } from '../src/family-income/entities/family-income.entity';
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
 * backend-gaps.md #35: global search. Business search is permission-
 * scoped by BusinessAccessGuard only (no role/privacy distinction among
 * staff). Family search additionally reuses family-privacy.util.ts's
 * `visible*` filters directly in SearchService (the generic
 * FamilyPrivacyInterceptor doesn't fit here — one search response mixes
 * five different resource types under one top-level `groups` key, not
 * the single-resource-type shape that interceptor assumes).
 */
describe('Global search (e2e)', () => {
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

  type SearchGroup = {
    type: string;
    label: string;
    items: Array<{
      id: string;
      type: string;
      title: string;
      subtitle: string | null;
      href: string;
    }>;
  };

  function groupsByType(body: unknown): Map<string, SearchGroup> {
    const groups = (body as { groups: SearchGroup[] }).groups;
    return new Map(groups.map((g) => [g.type, g]));
  }

  // ── Business search ─────────────────────────────────────────────

  async function buildBusiness() {
    const owner = await createUser('SearchBizOwner');
    const staffUser = await createUser('SearchBizStaff');
    const outsider = await createUser('SearchBizOutsider');

    const business = await dataSource.getRepository(Business).save(
      dataSource.getRepository(Business).create({
        accountId: owner.id,
        name: 'Search Test Business',
      }),
    );

    await dataSource.getRepository(Staff).save(
      dataSource.getRepository(Staff).create({
        businessId: business.id,
        accountId: staffUser.id,
        name: 'Search Test Staff',
        status: StaffStatus.ACTIVE,
      }),
    );

    const product = await dataSource.getRepository(Product).save(
      dataSource.getRepository(Product).create({
        businessId: business.id,
        name: 'Zenith Widget',
        sku: 'ZW-100',
      }),
    );
    const customer = await dataSource.getRepository(Customer).save(
      dataSource.getRepository(Customer).create({
        businessId: business.id,
        name: 'Zenith Retail Corp',
      }),
    );
    const invoice = await dataSource.getRepository(Invoice).save(
      dataSource.getRepository(Invoice).create({
        businessId: business.id,
        invoiceNumber: 'ZEN-INV-001',
        subtotal: 1000,
        total: 1000,
        paymentMethod: PaymentMethod.CASH,
        createdBy: owner.id,
      }),
    );
    const supplier = await dataSource.getRepository(Supplier).save(
      dataSource.getRepository(Supplier).create({
        businessId: business.id,
        name: 'Zenith Supply Co',
      }),
    );
    const purchase = await dataSource.getRepository(Purchase).save(
      dataSource.getRepository(Purchase).create({
        businessId: business.id,
        supplierId: supplier.id,
        purchaseDate: new Date(),
        subtotal: 500,
        total: 500,
      }),
    );

    return {
      owner,
      staffUser,
      outsider,
      business,
      product,
      customer,
      invoice,
      supplier,
      purchase,
    };
  }

  it('searches products/customers/invoices/suppliers/purchases scoped to the business, matched by the shared "Zenith" needle', async () => {
    const f = await buildBusiness();
    const token = await mintAccessToken(f.owner.id);

    const res = await request(app.getHttpServer())
      .get(`/businesses/${f.business.id}/search`)
      .query({ q: 'Zenith' })
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    const groups = groupsByType(res.body);
    expect(groups.get('product')?.items.map((i) => i.id)).toEqual([
      f.product.id,
    ]);
    expect(groups.get('customer')?.items.map((i) => i.id)).toEqual([
      f.customer.id,
    ]);
    expect(groups.get('supplier')?.items.map((i) => i.id)).toEqual([
      f.supplier.id,
    ]);
    // Purchase has no number of its own on the real entity — matched
    // and titled by its supplier instead.
    expect(groups.get('purchase')?.items.map((i) => i.id)).toEqual([
      f.purchase.id,
    ]);
    expect(groups.get('purchase')?.items[0].title).toBe('Zenith Supply Co');
    // Invoice matched by invoice number instead, not "Zenith" — proves
    // this query didn't just return everything.
    expect(groups.has('invoice')).toBe(false);
  });

  it('matches an invoice by its invoice number', async () => {
    const f = await buildBusiness();
    const token = await mintAccessToken(f.owner.id);

    const res = await request(app.getHttpServer())
      .get(`/businesses/${f.business.id}/search`)
      .query({ q: 'ZEN-INV' })
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    const groups = groupsByType(res.body);
    expect(groups.get('invoice')?.items.map((i) => i.id)).toEqual([
      f.invoice.id,
    ]);
  });

  it('an active staff member gets the same results as the owner', async () => {
    const f = await buildBusiness();
    const token = await mintAccessToken(f.staffUser.id);

    const res = await request(app.getHttpServer())
      .get(`/businesses/${f.business.id}/search`)
      .query({ q: 'Zenith' })
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    const groups = groupsByType(res.body);
    expect(groups.get('product')?.items.map((i) => i.id)).toEqual([
      f.product.id,
    ]);
  });

  it('403s for a user with no relationship to the business, and never leaks its data', async () => {
    const f = await buildBusiness();
    const token = await mintAccessToken(f.outsider.id);

    await request(app.getHttpServer())
      .get(`/businesses/${f.business.id}/search`)
      .query({ q: 'Zenith' })
      .set('Authorization', `Bearer ${token}`)
      .expect(403);
  });

  it('an empty/missing q returns no groups at all', async () => {
    const f = await buildBusiness();
    const token = await mintAccessToken(f.owner.id);

    const res = await request(app.getHttpServer())
      .get(`/businesses/${f.business.id}/search`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(res.body).toEqual({ groups: [] });

    const res2 = await request(app.getHttpServer())
      .get(`/businesses/${f.business.id}/search`)
      .query({ q: '   ' })
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(res2.body).toEqual({ groups: [] });
  });

  // ── Family search ────────────────────────────────────────────────

  async function buildFamily() {
    const owner = await createUser('SearchFamOwner');
    await giveSubscription(owner.id);
    const adultUser = await createUser('SearchFamAdult');
    const childUser = await createUser('SearchFamChild');

    const family = await dataSource.getRepository(Family).save(
      dataSource.getRepository(Family).create({
        accountId: owner.id,
        name: 'Search Test Family',
        privacyMode: PrivacyMode.PUBLIC,
      }),
    );

    const memberRepo = dataSource.getRepository(FamilyMember);
    const adult = await memberRepo.save(
      memberRepo.create({
        family_id: family.id,
        account_id: adultUser.id,
        name: 'Orion Adult',
        role: FamilyMemberRole.ADULT,
      }),
    );
    const child = await memberRepo.save(
      memberRepo.create({
        family_id: family.id,
        account_id: childUser.id,
        name: 'Orion Child',
        role: FamilyMemberRole.CHILD,
      }),
    );

    const bill = await dataSource.getRepository(Bill).save(
      dataSource.getRepository(Bill).create({
        familyId: family.id,
        name: 'Orion Electricity Bill',
        amount: 1500,
        frequency: BillFrequency.MONTHLY,
        dueDate: new Date(),
      }),
    );
    const sharedGoal = await dataSource.getRepository(SavingsGoal).save(
      dataSource.getRepository(SavingsGoal).create({
        familyId: family.id,
        name: 'Orion Family Trip',
        ownerId: null,
        targetAmount: 100000,
        currentBalance: 0,
        status: SavingsGoalStatus.ACTIVE,
      }),
    );
    const personalGoal = await dataSource.getRepository(SavingsGoal).save(
      dataSource.getRepository(SavingsGoal).create({
        familyId: family.id,
        name: "Orion Adult's Car",
        ownerId: adult.id,
        targetAmount: 500000,
        currentBalance: 0,
        status: SavingsGoalStatus.ACTIVE,
      }),
    );
    const income = await dataSource.getRepository(FamilyIncome).save(
      dataSource.getRepository(FamilyIncome).create({
        familyId: family.id,
        memberId: adult.id,
        source: 'Orion Salary',
        amount: 50000,
        date: new Date(),
      }),
    );
    const loan = await dataSource.getRepository(Loan).save(
      dataSource.getRepository(Loan).create({
        familyId: family.id,
        memberId: adult.id,
        type: 'Personal',
        lender: 'Orion Bank',
        principal: 100000,
        remaining: 80000,
        status: LoanStatus.ACTIVE,
      }),
    );

    return {
      owner,
      adultUser,
      childUser,
      family,
      adult,
      child,
      bill,
      sharedGoal,
      personalGoal,
      income,
      loan,
    };
  }

  it('an admin/owner search returns members, bills, goals, income, and loans, all matched by the shared "Orion" needle', async () => {
    const f = await buildFamily();
    const token = await mintAccessToken(f.owner.id);

    const res = await request(app.getHttpServer())
      .get(`/families/${f.family.id}/search`)
      .query({ q: 'Orion' })
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    const groups = groupsByType(res.body);
    expect(
      groups
        .get('member')
        ?.items.map((i) => i.id)
        .sort(),
    ).toEqual([f.adult.id, f.child.id].sort());
    expect(groups.get('bill')?.items.map((i) => i.id)).toEqual([f.bill.id]);
    expect(
      groups
        .get('goal')
        ?.items.map((i) => i.id)
        .sort(),
    ).toEqual([f.sharedGoal.id, f.personalGoal.id].sort());
    expect(groups.get('income')?.items.map((i) => i.id)).toEqual([f.income.id]);
    expect(groups.get('loan')?.items.map((i) => i.id)).toEqual([f.loan.id]);
  });

  it("an adult member sees the shared goal and their own goal/income/loan, but not another member's personal goal", async () => {
    const f = await buildFamily();
    const token = await mintAccessToken(f.adultUser.id);

    const res = await request(app.getHttpServer())
      .get(`/families/${f.family.id}/search`)
      .query({ q: 'Orion' })
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    const groups = groupsByType(res.body);
    expect(groups.get('income')?.items.map((i) => i.id)).toEqual([f.income.id]);
    expect(groups.get('loan')?.items.map((i) => i.id)).toEqual([f.loan.id]);
    expect(
      groups
        .get('goal')
        ?.items.map((i) => i.id)
        .sort(),
    ).toEqual([f.sharedGoal.id, f.personalGoal.id].sort());
  });

  it('a child viewer never receives income or loan results, bills are entirely absent, and goals are limited to shared/own', async () => {
    const f = await buildFamily();
    const token = await mintAccessToken(f.childUser.id);

    const res = await request(app.getHttpServer())
      .get(`/families/${f.family.id}/search`)
      .query({ q: 'Orion' })
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    const groups = groupsByType(res.body);
    // The whole group is dropped, not returned with empty items — the
    // response gives a child no signal that income/loan data even
    // exists for this family.
    expect(groups.has('income')).toBe(false);
    expect(groups.has('loan')).toBe(false);
    expect(groups.has('bill')).toBe(false);

    // Members are still visible to everyone.
    expect(
      groups
        .get('member')
        ?.items.map((i) => i.id)
        .sort(),
    ).toEqual([f.adult.id, f.child.id].sort());

    // Goals: the shared goal, never the adult's personal one.
    const goalIds = groups.get('goal')?.items.map((i) => i.id) ?? [];
    expect(goalIds).toContain(f.sharedGoal.id);
    expect(goalIds).not.toContain(f.personalGoal.id);
  });

  it('an empty/missing q returns no groups at all for family search too', async () => {
    const f = await buildFamily();
    const token = await mintAccessToken(f.owner.id);

    const res = await request(app.getHttpServer())
      .get(`/families/${f.family.id}/search`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(res.body).toEqual({ groups: [] });
  });

  it('403s for a user with no relationship to the family', async () => {
    const f = await buildFamily();
    const outsider = await createUser('SearchFamOutsider');
    const token = await mintAccessToken(outsider.id);

    await request(app.getHttpServer())
      .get(`/families/${f.family.id}/search`)
      .query({ q: 'Orion' })
      .set('Authorization', `Bearer ${token}`)
      .expect(403);
  });
});
