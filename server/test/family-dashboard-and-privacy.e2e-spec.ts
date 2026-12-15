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
import { Family, PrivacyMode } from '../src/families/entities/family.entity';
import {
  FamilyMember,
  FamilyMemberRole,
} from '../src/family-members/entities/family-member.entity';
import { FamilyIncome } from '../src/family-income/entities/family-income.entity';
import { FamilyExpense } from '../src/family-expense/entities/family-expense.entity';
import { Budget, BudgetPeriod } from '../src/budget/entities/budget.entity';
import {
  Bill,
  BillFrequency,
  BillStatus,
} from '../src/bill/entities/bill.entity';
import { Loan, LoanStatus } from '../src/loan/entities/loan.entity';
import {
  SavingsGoal,
  SavingsGoalStatus,
} from '../src/savings-goal/entities/savings-goal.entity';
import {
  Allowance,
  AllowancePeriod,
} from '../src/allowance/entities/allowance.entity';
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
 * backend-gaps.md #28 (family privacy enforcement, server-side) and #29
 * (family dashboard aggregate — GET /families/:familyId/dashboard).
 * Builds one family with two adult members, one child member, and a
 * PRIVATE privacyMode, then asserts each viewer sees exactly the gap
 * #28 contract's redaction/drop rules through the real dashboard
 * endpoint — not the mock.
 */
describe('Family dashboard aggregate + privacy enforcement (e2e)', () => {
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

  function todayPlusDays(days: number): Date {
    return new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  }

  async function buildFamily() {
    const owner = await createUser('Owner');
    await giveSubscription(owner.id);
    const adult1User = await createUser('Adult1');
    const adult2User = await createUser('Adult2');
    const childUser = await createUser('Child');

    const family = await dataSource.getRepository(Family).save(
      dataSource.getRepository(Family).create({
        accountId: owner.id,
        name: 'Privacy Test Family',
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

    const today = new Date();

    await dataSource.getRepository(FamilyIncome).save([
      dataSource.getRepository(FamilyIncome).create({
        familyId: family.id,
        memberId: adult1.id,
        source: 'Job',
        amount: 50000,
        date: today,
        category: 'Salary',
      }),
      dataSource.getRepository(FamilyIncome).create({
        familyId: family.id,
        memberId: adult2.id,
        source: 'Freelance',
        amount: 30000,
        date: today,
        category: 'Freelance',
      }),
    ]);

    await dataSource.getRepository(FamilyExpense).save([
      dataSource.getRepository(FamilyExpense).create({
        familyId: family.id,
        memberId: adult1.id,
        amount: 5000,
        category: 'Groceries',
        date: today,
        isShared: true,
      }),
      dataSource.getRepository(FamilyExpense).create({
        familyId: family.id,
        memberId: adult2.id,
        amount: 2000,
        category: 'Personal',
        date: today,
        isShared: false,
      }),
    ]);

    await dataSource.getRepository(Budget).save(
      dataSource.getRepository(Budget).create({
        familyId: family.id,
        memberId: null,
        category: 'Groceries',
        limitAmount: 10000,
        period: BudgetPeriod.MONTHLY,
        startDate: new Date(today.getFullYear(), today.getMonth(), 1),
      }),
    );

    await dataSource.getRepository(Bill).save(
      dataSource.getRepository(Bill).create({
        familyId: family.id,
        name: 'Electricity',
        amount: 1500,
        frequency: BillFrequency.MONTHLY,
        dueDate: todayPlusDays(3),
        status: BillStatus.PENDING,
      }),
    );

    await dataSource.getRepository(Loan).save(
      dataSource.getRepository(Loan).create({
        familyId: family.id,
        memberId: adult1.id,
        type: 'Personal',
        lender: 'Bank',
        principal: 100000,
        remaining: 80000,
        emiAmount: 5000,
        dueDate: todayPlusDays(5),
        status: LoanStatus.ACTIVE,
      }),
    );

    const goalShared = await dataSource.getRepository(SavingsGoal).save(
      dataSource.getRepository(SavingsGoal).create({
        familyId: family.id,
        name: 'Family Trip',
        ownerId: null,
        targetAmount: 100000,
        currentBalance: 40000,
        status: SavingsGoalStatus.ACTIVE,
      }),
    );
    const goalChild = await dataSource.getRepository(SavingsGoal).save(
      dataSource.getRepository(SavingsGoal).create({
        familyId: family.id,
        name: 'Bicycle',
        ownerId: child.id,
        targetAmount: 20000,
        currentBalance: 5000,
        status: SavingsGoalStatus.ACTIVE,
      }),
    );

    await dataSource.getRepository(Allowance).save(
      dataSource.getRepository(Allowance).create({
        familyId: family.id,
        childId: child.id,
        parentId: adult1.id,
        amount: 1000,
        period: AllowancePeriod.WEEKLY,
        spendingLimit: 500,
        startDate: today,
      }),
    );

    return {
      family,
      owner,
      adult1User,
      adult2User,
      childUser,
      adult1,
      adult2,
      child,
      goalShared,
      goalChild,
    };
  }

  it('admin (family owner) sees the full, unredacted dashboard', async () => {
    const f = await buildFamily();
    const token = await mintAccessToken(f.owner.id);

    const res = await request(app.getHttpServer())
      .get(`/families/${f.family.id}/dashboard`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    const body = res.body as {
      viewerRole: string;
      kpis: {
        incomeThisMonth: number;
        incomeHidden: boolean;
        expensesThisMonth: number;
      };
      budgetHealth: Array<{
        category: string;
        spent: number;
        limitAmount: number;
        percent: number;
      }>;
      dueSoon: { bills: unknown[]; loanEmis: unknown[] };
      savingsGoalsTop3: Array<{ id: string }>;
      recentTransactions: Array<{ amountHidden: boolean }>;
    };

    expect(body.viewerRole).toBe('admin');
    expect(body.kpis.incomeThisMonth).toBe(80000);
    expect(body.kpis.incomeHidden).toBe(false);
    expect(body.kpis.expensesThisMonth).toBe(7000);
    expect(body.budgetHealth).toHaveLength(1);
    expect(body.budgetHealth[0]).toMatchObject({
      category: 'Groceries',
      spent: 5000,
      limitAmount: 10000,
      percent: 50,
    });
    expect(body.dueSoon.bills).toHaveLength(1);
    expect(body.dueSoon.loanEmis).toHaveLength(1);
    expect(body.savingsGoalsTop3.map((g) => g.id).sort()).toEqual(
      [f.goalShared.id, f.goalChild.id].sort(),
    );
    expect(body.recentTransactions.every((t) => !t.amountHidden)).toBe(true);
    expect(body.recentTransactions).toHaveLength(4);
  });

  it("adult member sees shared data, their own income unredacted, and another member's personal expense dropped entirely", async () => {
    const f = await buildFamily();
    const token = await mintAccessToken(f.adult1User.id);

    const res = await request(app.getHttpServer())
      .get(`/families/${f.family.id}/dashboard`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    const body = res.body as {
      viewerRole: string;
      kpis: {
        incomeThisMonth: number;
        incomeHidden: boolean;
        expensesThisMonth: number;
      };
      dueSoon: { loanEmis: Array<{ loanId: string }> };
      recentTransactions: Array<{
        id: string;
        amount: number | null;
        amountHidden: boolean;
        memberId: string | null;
      }>;
    };

    expect(body.viewerRole).toBe('adult');
    // Own income (50000) counted in full; adult2's income is redacted to
    // null and contributes 0 to the KPI total, not its real amount.
    expect(body.kpis.incomeThisMonth).toBe(50000);
    expect(body.kpis.incomeHidden).toBe(true);
    // adult2's personal (non-shared) expense never reaches this
    // response at all — only the shared 5000 expense does.
    expect(body.kpis.expensesThisMonth).toBe(5000);
    // Only this viewer's own loan is visible.
    expect(body.dueSoon.loanEmis).toHaveLength(1);

    const ownIncomeRow = body.recentTransactions.find(
      (t) => t.memberId === f.adult1.id && t.amount !== null,
    );
    expect(ownIncomeRow?.amount).toBe(50000);
    expect(ownIncomeRow?.amountHidden).toBe(false);

    const hiddenIncomeRow = body.recentTransactions.find(
      (t) => t.memberId === f.adult2.id,
    );
    expect(hiddenIncomeRow).toBeDefined();
    expect(hiddenIncomeRow?.amount).toBeNull();
    expect(hiddenIncomeRow?.amountHidden).toBe(true);

    // adult2's personal expense (2000) must never appear anywhere in
    // this viewer's response body.
    expect(JSON.stringify(body)).not.toContain('"amount":2000');
  });

  it('a second adult sees their own personal expense plus the shared one, but has no visible loans', async () => {
    const f = await buildFamily();
    const token = await mintAccessToken(f.adult2User.id);

    const res = await request(app.getHttpServer())
      .get(`/families/${f.family.id}/dashboard`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    const body = res.body as {
      kpis: {
        expensesThisMonth: number;
        incomeThisMonth: number;
        incomeHidden: boolean;
      };
      dueSoon: { loanEmis: unknown[] };
    };

    expect(body.kpis.expensesThisMonth).toBe(7000); // shared 5000 + own 2000
    expect(body.kpis.incomeThisMonth).toBe(30000); // own only
    expect(body.kpis.incomeHidden).toBe(true);
    expect(body.dueSoon.loanEmis).toHaveLength(0); // the loan belongs to adult1
  });

  it('a child viewer gets the smaller child-shaped payload: own allowance + own/shared goals only', async () => {
    const f = await buildFamily();
    const token = await mintAccessToken(f.childUser.id);

    const res = await request(app.getHttpServer())
      .get(`/families/${f.family.id}/dashboard`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    const body = res.body as {
      viewerRole: string;
      allowance: {
        amount: number;
        period: string;
        spendingLimit: number | null;
      } | null;
      ownGoals: Array<{ id: string }>;
      sharedGoals: Array<{ id: string }>;
    };

    expect(body.viewerRole).toBe('child');
    expect(body.allowance).toMatchObject({
      amount: 1000,
      period: 'WEEKLY',
      spendingLimit: 500,
    });
    expect(body.ownGoals.map((g) => g.id)).toEqual([f.goalChild.id]);
    expect(body.sharedGoals.map((g) => g.id)).toEqual([f.goalShared.id]);
    // Nothing income/expense/budget/loan-shaped should be present at all.
    expect(body).not.toHaveProperty('kpis');
    expect(body).not.toHaveProperty('budgetHealth');
  });

  it('someone with no relationship to the family gets 403, and the month query param changes only the date-scoped figures', async () => {
    const f = await buildFamily();
    const stranger = await createUser('Stranger');
    const strangerToken = await mintAccessToken(stranger.id);

    await request(app.getHttpServer())
      .get(`/families/${f.family.id}/dashboard`)
      .set('Authorization', `Bearer ${strangerToken}`)
      .expect(403);

    const ownerToken = await mintAccessToken(f.owner.id);
    const farPastMonth = new Date();
    farPastMonth.setMonth(farPastMonth.getMonth() - 6);
    const monthParam = `${farPastMonth.getFullYear()}-${String(farPastMonth.getMonth() + 1).padStart(2, '0')}`;

    const res = await request(app.getHttpServer())
      .get(`/families/${f.family.id}/dashboard`)
      .query({ month: monthParam })
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);

    const body = res.body as {
      month: string;
      kpis: { incomeThisMonth: number; expensesThisMonth: number };
      budgetHealth: unknown[];
    };
    expect(body.month).toBe(monthParam);
    expect(body.kpis.incomeThisMonth).toBe(0);
    expect(body.kpis.expensesThisMonth).toBe(0);
    // Budget health tracks the budget's OWN current cycle, independent
    // of the dashboard's `month` filter — still present.
    expect(body.budgetHealth).toHaveLength(1);
  });
});
