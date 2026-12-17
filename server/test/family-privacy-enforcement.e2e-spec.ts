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
import { Bill, BillFrequency } from '../src/bill/entities/bill.entity';
import { Loan, LoanStatus } from '../src/loan/entities/loan.entity';
import {
  SavingsGoal,
  SavingsGoalStatus,
} from '../src/savings-goal/entities/savings-goal.entity';
import { GoalContribution } from '../src/goal-contribution/entities/goal-contribution.entity';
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
 * backend-gaps.md #28: proves the centralized mechanism
 * (FamilyAccessGuard/GoalAccessGuard resolving `request.familyViewer`,
 * FamilyPrivacyInterceptor applying family-privacy.util.ts's
 * `visible*` filters off @FamilyPrivacyResource metadata, and the
 * guards' own default child-write block) actually holds across EVERY
 * family sub-resource, not just the dashboard aggregate (gap #29,
 * covered by family-dashboard-and-privacy.e2e-spec.ts).
 */
describe('Family privacy enforcement across all sub-resources (e2e)', () => {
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

  async function buildFamily() {
    const owner = await createUser('PrivOwner');
    await giveSubscription(owner.id);
    const adult1User = await createUser('PrivAdult1');
    const adult2User = await createUser('PrivAdult2');
    const childUser = await createUser('PrivChild');

    const family = await dataSource.getRepository(Family).save(
      dataSource.getRepository(Family).create({
        accountId: owner.id,
        name: 'Privacy Enforcement Family',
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
        monthly_income: 50000,
      }),
    );
    const adult2 = await memberRepo.save(
      memberRepo.create({
        family_id: family.id,
        account_id: adult2User.id,
        name: 'Adult Two',
        role: FamilyMemberRole.ADULT,
        monthly_income: 30000,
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

    const income1 = await dataSource.getRepository(FamilyIncome).save(
      dataSource.getRepository(FamilyIncome).create({
        familyId: family.id,
        memberId: adult1.id,
        amount: 50000,
        date: today,
        category: 'Salary',
      }),
    );
    // A second adult's own income row — needed to prove PRIVATE-mode
    // redaction actually happens (amount: null, amountHidden: true) on
    // ANOTHER member's row, not just that the viewer's own row looks
    // right. income1 alone can't tell "redacted" apart from "there was
    // nothing else to redact."
    const income2 = await dataSource.getRepository(FamilyIncome).save(
      dataSource.getRepository(FamilyIncome).create({
        familyId: family.id,
        memberId: adult2.id,
        amount: 30000,
        date: today,
        category: 'Salary',
      }),
    );

    const sharedExpense = await dataSource.getRepository(FamilyExpense).save(
      dataSource.getRepository(FamilyExpense).create({
        familyId: family.id,
        memberId: adult1.id,
        amount: 5000,
        category: 'Groceries',
        date: today,
        isShared: true,
      }),
    );
    const adult2PersonalExpense = await dataSource
      .getRepository(FamilyExpense)
      .save(
        dataSource.getRepository(FamilyExpense).create({
          familyId: family.id,
          memberId: adult2.id,
          amount: 2000,
          category: 'Personal',
          date: today,
          isShared: false,
        }),
      );

    const budget = await dataSource.getRepository(Budget).save(
      dataSource.getRepository(Budget).create({
        familyId: family.id,
        memberId: null,
        category: 'Groceries',
        limitAmount: 10000,
        period: BudgetPeriod.MONTHLY,
        startDate: new Date(today.getFullYear(), today.getMonth(), 1),
      }),
    );

    const bill = await dataSource.getRepository(Bill).save(
      dataSource.getRepository(Bill).create({
        familyId: family.id,
        name: 'Electricity',
        amount: 1500,
        frequency: BillFrequency.MONTHLY,
        dueDate: today,
      }),
    );

    const loan = await dataSource.getRepository(Loan).save(
      dataSource.getRepository(Loan).create({
        familyId: family.id,
        memberId: adult1.id,
        type: 'Personal',
        principal: 100000,
        remaining: 80000,
        status: LoanStatus.ACTIVE,
      }),
    );

    const sharedGoal = await dataSource.getRepository(SavingsGoal).save(
      dataSource.getRepository(SavingsGoal).create({
        familyId: family.id,
        name: 'Family Trip',
        ownerId: null,
        targetAmount: 100000,
        currentBalance: 40000,
        status: SavingsGoalStatus.ACTIVE,
      }),
    );
    const personalGoal = await dataSource.getRepository(SavingsGoal).save(
      dataSource.getRepository(SavingsGoal).create({
        familyId: family.id,
        name: "Adult1's Car",
        ownerId: adult1.id,
        targetAmount: 500000,
        currentBalance: 10000,
        status: SavingsGoalStatus.ACTIVE,
      }),
    );
    const childGoal = await dataSource.getRepository(SavingsGoal).save(
      dataSource.getRepository(SavingsGoal).create({
        familyId: family.id,
        name: 'Bicycle',
        ownerId: child.id,
        targetAmount: 20000,
        currentBalance: 5000,
        status: SavingsGoalStatus.ACTIVE,
      }),
    );

    const contribution = await dataSource.getRepository(GoalContribution).save(
      dataSource.getRepository(GoalContribution).create({
        goalId: sharedGoal.id,
        memberId: adult1.id,
        amount: 1000,
        date: today,
      }),
    );

    const allowance = await dataSource.getRepository(Allowance).save(
      dataSource.getRepository(Allowance).create({
        familyId: family.id,
        childId: child.id,
        parentId: adult1.id,
        amount: 1000,
        period: AllowancePeriod.WEEKLY,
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
      income1,
      income2,
      sharedExpense,
      adult2PersonalExpense,
      budget,
      bill,
      loan,
      sharedGoal,
      personalGoal,
      childGoal,
      contribution,
      allowance,
    };
  }

  it("a child viewer's GET requests never expose another member's income, loans, or personal expenses, and see only their own/shared goals+allowance", async () => {
    const f = await buildFamily();
    const token = await mintAccessToken(f.childUser.id);
    const auth = (path: string) =>
      request(app.getHttpServer())
        .get(path)
        .set('Authorization', `Bearer ${token}`);
    const fid = f.family.id;

    const incomeList = await auth(`/families/${fid}/incomes`).expect(200);
    expect(incomeList.body).toEqual([]);
    await auth(`/families/${fid}/incomes/${f.income1.id}`).expect(404);

    const expenseList = await auth(`/families/${fid}/expenses`).expect(200);
    expect(expenseList.body).toEqual([]);
    await auth(`/families/${fid}/expenses/${f.sharedExpense.id}`).expect(404);

    const budgetList = await auth(`/families/${fid}/budgets`).expect(200);
    expect(budgetList.body).toEqual([]);
    await auth(`/families/${fid}/budgets/${f.budget.id}`).expect(404);
    await auth(`/families/${fid}/budgets/${f.budget.id}/progress`).expect(404);

    const billList = await auth(`/families/${fid}/bills`).expect(200);
    expect(billList.body).toEqual([]);
    await auth(`/families/${fid}/bills/${f.bill.id}`).expect(404);

    const loanList = await auth(`/families/${fid}/loans`).expect(200);
    expect(loanList.body).toEqual([]);
    await auth(`/families/${fid}/loans/${f.loan.id}`).expect(404);

    // Goals: own + shared visible, another member's personal goal is not.
    const goalListRes = await auth(`/families/${fid}/savings-goals`).expect(
      200,
    );
    const goalIds = (goalListRes.body as Array<{ id: string }>).map(
      (g) => g.id,
    );
    expect(goalIds.sort()).toEqual([f.sharedGoal.id, f.childGoal.id].sort());
    expect(goalIds).not.toContain(f.personalGoal.id);

    // Shared goal is visible by id, but its contributions are hidden.
    const sharedGoalRes = await auth(
      `/families/${fid}/savings-goals/${f.sharedGoal.id}`,
    ).expect(200);
    expect(
      (sharedGoalRes.body as { contributions: unknown[] }).contributions,
    ).toEqual([]);
    // Another member's personal goal 404s outright.
    await auth(`/families/${fid}/savings-goals/${f.personalGoal.id}`).expect(
      404,
    );

    // Contributions list on the shared goal is empty for a child, even
    // though the goal itself is visible.
    const contribRes = await auth(
      `/goals/${f.sharedGoal.id}/contributions`,
    ).expect(200);
    expect(contribRes.body).toEqual([]);
    // Contributions on a goal the child can't see at all -> 404 via GoalAccessGuard.
    await auth(`/goals/${f.personalGoal.id}/contributions`).expect(404);

    // Allowance: only their own.
    const allowanceListRes = await auth(`/families/${fid}/allowances`).expect(
      200,
    );
    expect(
      (allowanceListRes.body as Array<{ id: string }>).map((a) => a.id),
    ).toEqual([f.allowance.id]);

    // Members list is visible (never row-filtered) but income is redacted
    // for everyone except themself — a child has no memberId of their own
    // monthly_income set, but confirm another member's is hidden.
    const membersRes = await auth(`/families/${fid}/members`).expect(200);
    const adult1Row = (
      membersRes.body as Array<{ id: string; monthly_income: number | null }>
    ).find((m) => m.id === f.adult1.id);
    expect(adult1Row?.monthly_income).toBeNull();
  });

  it('a child mutation is rejected (403) on every family sub-resource', async () => {
    const f = await buildFamily();
    const token = await mintAccessToken(f.childUser.id);
    const fid = f.family.id;
    const authed = (method: 'post' | 'patch' | 'delete', path: string) =>
      request(app.getHttpServer())
        [method](path)
        .set('Authorization', `Bearer ${token}`);

    const mutations: Array<
      ['post' | 'patch' | 'delete', string, Record<string, unknown>?]
    > = [
      [
        'post',
        `/families/${fid}/incomes`,
        { memberId: f.adult1.id, amount: 100, date: '2026-01-01' },
      ],
      ['patch', `/families/${fid}/incomes/${f.income1.id}`, { amount: 1 }],
      ['delete', `/families/${fid}/incomes/${f.income1.id}`],
      [
        'post',
        `/families/${fid}/expenses`,
        { amount: 100, category: 'x', date: '2026-01-01' },
      ],
      ['delete', `/families/${fid}/expenses/${f.sharedExpense.id}`],
      [
        'post',
        `/families/${fid}/budgets`,
        {
          category: 'x',
          limitAmount: 1,
          period: 'MONTHLY',
          startDate: '2026-01-01',
        },
      ],
      ['delete', `/families/${fid}/budgets/${f.budget.id}`],
      [
        'post',
        `/families/${fid}/bills`,
        { name: 'x', amount: 1, frequency: 'MONTHLY', dueDate: '2026-01-01' },
      ],
      [
        'post',
        `/families/${fid}/bills/${f.bill.id}/mark-paid`,
        { paidBy: f.adult1.id },
      ],
      ['delete', `/families/${fid}/bills/${f.bill.id}`],
      ['post', `/families/${fid}/loans`, { type: 'x', principal: 1 }],
      ['post', `/families/${fid}/loans/${f.loan.id}/payments`, { amount: 1 }],
      ['delete', `/families/${fid}/loans/${f.loan.id}`],
      [
        'post',
        `/families/${fid}/savings-goals`,
        { name: 'x', targetAmount: 1 },
      ],
      [
        'patch',
        `/families/${fid}/savings-goals/${f.childGoal.id}/status`,
        { status: 'PAUSED' },
      ],
      ['delete', `/families/${fid}/savings-goals/${f.childGoal.id}`],
      [
        'post',
        `/goals/${f.sharedGoal.id}/contributions`,
        { memberId: f.child.id, amount: 1 },
      ],
      [
        'delete',
        `/goals/${f.sharedGoal.id}/contributions/${f.contribution.id}`,
      ],
      [
        'post',
        `/families/${fid}/allowances`,
        {
          childId: f.child.id,
          parentId: f.adult1.id,
          amount: 1,
          period: 'WEEKLY',
          startDate: '2026-01-01',
        },
      ],
      ['delete', `/families/${fid}/allowances/${f.allowance.id}`],
      ['post', `/families/${fid}/members`, { name: 'x' }],
      ['patch', `/families/${fid}/members/${f.adult1.id}`, { name: 'y' }],
      ['delete', `/families/${fid}/members/${f.adult1.id}`],
    ];

    const failures: string[] = [];
    for (const [method, path, body] of mutations) {
      const res = await authed(method, path).send(body ?? {});
      if (res.status !== 403) {
        failures.push(
          `${method.toUpperCase()} ${path} -> expected 403, got ${res.status}`,
        );
      }
    }

    expect(failures).toEqual([]);
  });

  it('an adult viewer sees shared + own data, with PRIVATE-mode redaction for another member, and admin sees everything unredacted', async () => {
    const f = await buildFamily();
    const adult1Token = await mintAccessToken(f.adult1User.id);
    const ownerToken = await mintAccessToken(f.owner.id);
    const fid = f.family.id;

    const incomeAsAdult1 = await request(app.getHttpServer())
      .get(`/families/${fid}/incomes`)
      .set('Authorization', `Bearer ${adult1Token}`)
      .expect(200);
    const rows = incomeAsAdult1.body as Array<{
      memberId: string;
      amount: number | null;
      amountHidden: boolean;
    }>;
    const ownRow = rows.find((r) => r.memberId === f.adult1.id);
    expect(ownRow?.amount).toBe(50000);
    expect(ownRow?.amountHidden).toBe(false);

    // adult2's personal (non-shared) expense is dropped entirely for adult1.
    const expensesAsAdult1 = await request(app.getHttpServer())
      .get(`/families/${fid}/expenses`)
      .set('Authorization', `Bearer ${adult1Token}`)
      .expect(200);
    expect(
      (expensesAsAdult1.body as Array<{ amount: number }>).some(
        (e) => Number(e.amount) === 2000,
      ),
    ).toBe(false);

    // adult1 sees only their own loan, not a loan belonging to another member.
    const loansAsAdult1 = await request(app.getHttpServer())
      .get(`/families/${fid}/loans`)
      .set('Authorization', `Bearer ${adult1Token}`)
      .expect(200);
    expect(
      (loansAsAdult1.body as Array<{ id: string }>).map((l) => l.id),
    ).toEqual([f.loan.id]);

    // Admin (owner) sees the full goal list and the shared goal's full contributions.
    const goalsAsOwner = await request(app.getHttpServer())
      .get(`/families/${fid}/savings-goals`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);
    expect((goalsAsOwner.body as Array<{ id: string }>).length).toBe(3);

    const sharedGoalAsOwner = await request(app.getHttpServer())
      .get(`/families/${fid}/savings-goals/${f.sharedGoal.id}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);
    expect(
      (sharedGoalAsOwner.body as { contributions: unknown[] }).contributions
        .length,
    ).toBe(1);
  });

  /**
   * Explicit confirmation (requested alongside group-2 follow-up work)
   * that an ADULT viewer under PRIVATE mode gets another member's
   * personal income/expenses redacted-or-excluded on every family GET
   * that surfaces them — not just the dashboard aggregate (gap #29) or
   * the child-viewer sweep above. Income is redacted-in-place (row kept,
   * amount nulled); expenses are dropped outright — both per
   * family-privacy.util.ts's documented contract.
   */
  it("an adult viewer never sees another adult's actual income/expense amounts anywhere — list, detail, dashboard, or the members list — under PRIVATE mode", async () => {
    const f = await buildFamily();
    const adult1Token = await mintAccessToken(f.adult1User.id);
    const fid = f.family.id;
    const auth = (path: string) =>
      request(app.getHttpServer())
        .get(path)
        .set('Authorization', `Bearer ${adult1Token}`);

    // Incomes list: adult2's row is present (not dropped) but redacted;
    // adult1's own row is untouched.
    const incomeList = await auth(`/families/${fid}/incomes`).expect(200);
    const rows = incomeList.body as Array<{
      id: string;
      memberId: string;
      amount: number | null;
      amountHidden: boolean;
    }>;
    const ownRow = rows.find((r) => r.memberId === f.adult1.id);
    const otherRow = rows.find((r) => r.memberId === f.adult2.id);
    expect(ownRow).toMatchObject({ amount: 50000, amountHidden: false });
    expect(otherRow).toMatchObject({ amount: null, amountHidden: true });

    // Income detail: same redaction, not a 404 — the record is still
    // "listed," per family-privacy.util.ts's contract for income
    // specifically (unlike expenses, below).
    const otherIncomeDetail = await auth(
      `/families/${fid}/incomes/${f.income2.id}`,
    ).expect(200);
    expect(otherIncomeDetail.body).toMatchObject({
      amount: null,
      amountHidden: true,
    });

    // Expense detail: adult2's PERSONAL expense 404s for adult1 — dropped
    // entirely, consistent with the list already dropping it (tested
    // above), now confirmed for the single-record route too.
    await auth(
      `/families/${fid}/expenses/${f.adult2PersonalExpense.id}`,
    ).expect(404);
    // The SHARED expense (also written by adult1) is still visible to adult1.
    await auth(`/families/${fid}/expenses/${f.sharedExpense.id}`).expect(200);

    // Dashboard: flags that some income was hidden, and the redacted
    // transaction in the recent-activity feed never carries the real
    // amount.
    const dashboard = await auth(`/families/${fid}/dashboard`).expect(200);
    const dashboardBody = dashboard.body as {
      kpis: { incomeHidden: boolean };
      recentTransactions: Array<{
        memberId: string;
        type: string;
        amount: number | null;
        amountHidden: boolean;
      }>;
    };
    expect(dashboardBody.kpis.incomeHidden).toBe(true);
    const otherTransaction = dashboardBody.recentTransactions.find(
      (t) => t.type === 'income' && t.memberId === f.adult2.id,
    );
    expect(otherTransaction).toMatchObject({
      amount: null,
      amountHidden: true,
    });

    // Members list: adult2's monthly_income is redacted the same way.
    const membersRes = await auth(`/families/${fid}/members`).expect(200);
    const adult2Row = (
      membersRes.body as Array<{
        id: string;
        monthly_income: number | null;
        incomeHidden: boolean;
      }>
    ).find((m) => m.id === f.adult2.id);
    expect(adult2Row).toMatchObject({
      monthly_income: null,
      incomeHidden: true,
    });
  });
});
