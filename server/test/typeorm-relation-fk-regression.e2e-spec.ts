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
import { Family } from '../src/families/entities/family.entity';
import {
  FamilyMember,
  FamilyMemberRole,
} from '../src/family-members/entities/family-member.entity';
import { Budget, BudgetPeriod } from '../src/budget/entities/budget.entity';
import { Loan } from '../src/loan/entities/loan.entity';
import { FamilyExpense } from '../src/family-expense/entities/family-expense.entity';
import { SavingsGoal } from '../src/savings-goal/entities/savings-goal.entity';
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
 * Regression coverage for a systemic TypeORM footgun found twice
 * independently (AdminManagementService.changeRole, BillService
 * .markAsPaid) and then confirmed by code audit in four more places:
 * loading an entity WITH a ManyToOne relation, then reassigning only
 * the scalar FK column and calling save() — TypeORM resolves the FK
 * from the still-loaded (now stale) relation object, not the scalar,
 * so the reassignment silently never persists. See
 * docs/backend-overview.md's "Changing a relation" convention.
 *
 * Every test here re-reads the row with a FRESH repository call after
 * the HTTP request — not the response body, which is what made all of
 * these bugs invisible in the first place (the in-memory object/response
 * can look right even when the database never actually changed).
 */
describe('TypeORM relation-vs-scalar FK regression (e2e)', () => {
  let app: INestApplication<App>;
  let dataSource: DataSource;
  let jwtService: JwtService;
  let jwtConfig: ConfigType<typeof jwtConfiguration>;
  let enterprisePlan: Plan;
  let proPlan: Plan;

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
    proPlan =
      (await planRepo.findOne({ where: { type: PlanType.PRO } })) ??
      (await planRepo.save(
        planRepo.create({
          type: PlanType.PRO,
          name: PlanType.PRO,
          priceMonthly: 499,
          priceYearly: 4999,
        }),
      ));
    for (const plan of [enterprisePlan, proPlan]) {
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

  async function createOwnerWithFamily(): Promise<{
    owner: User;
    family: Family;
    memberA: FamilyMember;
    memberB: FamilyMember;
    token: string;
  }> {
    const owner = await createUser('RelFkOwner');
    await dataSource.getRepository(Subscription).save(
      dataSource.getRepository(Subscription).create({
        accountId: owner.id,
        planId: enterprisePlan.id,
        billingCycle: BillingCycle.MONTHLY,
        status: SubscriptionStatus.ACTIVE,
        startsAt: new Date(),
        expiresAt: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
      }),
    );
    const family = await dataSource.getRepository(Family).save(
      dataSource.getRepository(Family).create({
        accountId: owner.id,
        name: 'Relation FK Regression Family',
      }),
    );
    const memberRepo = dataSource.getRepository(FamilyMember);
    const memberA = await memberRepo.save(
      memberRepo.create({
        family_id: family.id,
        name: 'Member A',
        role: FamilyMemberRole.ADULT,
      }),
    );
    const memberB = await memberRepo.save(
      memberRepo.create({
        family_id: family.id,
        name: 'Member B',
        role: FamilyMemberRole.ADULT,
      }),
    );
    return {
      owner,
      family,
      memberA,
      memberB,
      token: await mintAccessToken(owner.id),
    };
  }

  it('budget: reassigning memberId via PATCH actually persists to the database', async () => {
    const { family, memberA, memberB, token } = await createOwnerWithFamily();
    const budget = await dataSource.getRepository(Budget).save(
      dataSource.getRepository(Budget).create({
        familyId: family.id,
        memberId: memberA.id,
        category: 'Groceries',
        limitAmount: 5000,
        period: BudgetPeriod.MONTHLY,
        startDate: new Date('2026-01-01'),
      }),
    );

    await request(app.getHttpServer())
      .patch(`/families/${family.id}/budgets/${budget.id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ memberId: memberB.id })
      .expect(200);

    const reread = await dataSource
      .getRepository(Budget)
      .findOneOrFail({ where: { id: budget.id } });
    expect(reread.memberId).toBe(memberB.id);
  });

  it('loan: reassigning memberId via PATCH actually persists to the database', async () => {
    const { family, memberA, memberB, token } = await createOwnerWithFamily();
    const loan = await dataSource.getRepository(Loan).save(
      dataSource.getRepository(Loan).create({
        familyId: family.id,
        memberId: memberA.id,
        type: 'Personal',
        principal: 10000,
        remaining: 10000,
      }),
    );

    await request(app.getHttpServer())
      .patch(`/families/${family.id}/loans/${loan.id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ memberId: memberB.id })
      .expect(200);

    const reread = await dataSource
      .getRepository(Loan)
      .findOneOrFail({ where: { id: loan.id } });
    expect(reread.memberId).toBe(memberB.id);
  });

  it('family expense: reassigning memberId via PATCH actually persists to the database', async () => {
    const { family, memberA, memberB, token } = await createOwnerWithFamily();
    const expense = await dataSource.getRepository(FamilyExpense).save(
      dataSource.getRepository(FamilyExpense).create({
        familyId: family.id,
        memberId: memberA.id,
        amount: 1200,
        category: 'Dining',
        date: new Date('2026-01-05'),
      }),
    );

    await request(app.getHttpServer())
      .patch(`/families/${family.id}/expenses/${expense.id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ memberId: memberB.id })
      .expect(200);

    const reread = await dataSource
      .getRepository(FamilyExpense)
      .findOneOrFail({ where: { id: expense.id } });
    expect(reread.memberId).toBe(memberB.id);
  });

  it('savings goal: reassigning ownerId via PATCH actually persists to the database', async () => {
    const { family, memberA, memberB, token } = await createOwnerWithFamily();
    const goal = await dataSource.getRepository(SavingsGoal).save(
      dataSource.getRepository(SavingsGoal).create({
        familyId: family.id,
        ownerId: memberA.id,
        name: 'New Laptop',
        targetAmount: 150000,
        currentBalance: 0,
      }),
    );

    await request(app.getHttpServer())
      .patch(`/families/${family.id}/savings-goals/${goal.id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ ownerId: memberB.id })
      .expect(200);

    const reread = await dataSource
      .getRepository(SavingsGoal)
      .findOneOrFail({ where: { id: goal.id } });
    expect(reread.ownerId).toBe(memberB.id);
  });

  it('subscription: PATCH /subscriptions/upgrade reassigning planId actually persists to the database', async () => {
    const admin = await createUser('RelFkAdmin');
    await dataSource
      .getRepository(User)
      .update({ id: admin.id }, { isSuperadmin: true });

    const subscription = await dataSource.getRepository(Subscription).save(
      dataSource.getRepository(Subscription).create({
        accountId: admin.id,
        planId: enterprisePlan.id,
        billingCycle: BillingCycle.MONTHLY,
        status: SubscriptionStatus.ACTIVE,
        startsAt: new Date(),
        expiresAt: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
      }),
    );
    const token = await mintAccessToken(admin.id);

    await request(app.getHttpServer())
      .patch('/subscriptions/upgrade')
      .set('Authorization', `Bearer ${token}`)
      .send({ planType: PlanType.PRO })
      .expect(200);

    const reread = await dataSource
      .getRepository(Subscription)
      .findOneOrFail({ where: { id: subscription.id } });
    expect(reread.planId).toBe(proPlan.id);
  });
});
