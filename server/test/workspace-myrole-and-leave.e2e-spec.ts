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
import { Family } from '../src/families/entities/family.entity';
import {
  FamilyMember,
  FamilyMemberRole,
} from '../src/family-members/entities/family-member.entity';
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
 * backend-gaps.md #39: `myRole` on GET /businesses + GET /families, and
 * self-service "leave workspace" for a non-owner. Covers: a staff
 * member/family member now shows up in their own workspace list (not
 * just the owner's), the owner can never leave, and a family's only
 * ADMIN-role member can't leave without first transferring that role.
 */
describe('Workspace myRole + leave (e2e)', () => {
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

  async function createOwner(): Promise<{ user: User; token: string }> {
    const user = await createUser('WorkspaceOwner');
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

  // ── Businesses ──────────────────────────────────────────────────────

  it('GET /businesses includes a business the caller is staff of, with myRole set to the staff role', async () => {
    const { user: owner } = await createOwner();
    const business = await dataSource.getRepository(Business).save(
      dataSource.getRepository(Business).create({
        accountId: owner.id,
        name: 'MyRole Test Business',
      }),
    );
    const staffUser = await createUser('StaffMember');
    await dataSource.getRepository(Staff).save(
      dataSource.getRepository(Staff).create({
        businessId: business.id,
        accountId: staffUser.id,
        name: 'Staff Member',
        role: 'MANAGER',
        status: StaffStatus.ACTIVE,
      }),
    );
    const staffToken = await mintAccessToken(staffUser.id);

    const res = await request(app.getHttpServer())
      .get('/businesses')
      .set('Authorization', `Bearer ${staffToken}`)
      .expect(200);
    const row = (res.body as Array<{ id: string; myRole: string }>).find(
      (b) => b.id === business.id,
    );
    expect(row).toBeDefined();
    expect(row?.myRole).toBe('MANAGER');
  });

  it("GET /businesses shows the owner's own business with myRole OWNER", async () => {
    const { user: owner, token } = await createOwner();
    const business = await dataSource.getRepository(Business).save(
      dataSource.getRepository(Business).create({
        accountId: owner.id,
        name: 'Owner MyRole Business',
      }),
    );

    const res = await request(app.getHttpServer())
      .get('/businesses')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    const row = (res.body as Array<{ id: string; myRole: string }>).find(
      (b) => b.id === business.id,
    );
    expect(row?.myRole).toBe('OWNER');
  });

  it('owner cannot leave their own business', async () => {
    const { user: owner, token } = await createOwner();
    const business = await dataSource.getRepository(Business).save(
      dataSource.getRepository(Business).create({
        accountId: owner.id,
        name: 'Owner Cannot Leave Business',
      }),
    );

    await request(app.getHttpServer())
      .post(`/businesses/${business.id}/leave`)
      .set('Authorization', `Bearer ${token}`)
      .expect(400);
  });

  it('a staff member can leave a business, and loses access afterward', async () => {
    const { user: owner } = await createOwner();
    const business = await dataSource.getRepository(Business).save(
      dataSource.getRepository(Business).create({
        accountId: owner.id,
        name: 'Staff Leave Business',
      }),
    );
    const staffUser = await createUser('LeavingStaff');
    const staff = await dataSource.getRepository(Staff).save(
      dataSource.getRepository(Staff).create({
        businessId: business.id,
        accountId: staffUser.id,
        name: 'Leaving Staff',
        role: 'CASHIER',
        status: StaffStatus.ACTIVE,
      }),
    );
    const staffToken = await mintAccessToken(staffUser.id);

    await request(app.getHttpServer())
      .post(`/businesses/${business.id}/leave`)
      .set('Authorization', `Bearer ${staffToken}`)
      .expect(204);

    const staffAfter = await dataSource
      .getRepository(Staff)
      .findOne({ where: { id: staff.id } });
    expect(staffAfter).toBeNull();

    // Access is gone — the same route that worked a moment ago via
    // BusinessAccessGuard now 403s.
    await request(app.getHttpServer())
      .get(`/businesses/${business.id}/staff`)
      .set('Authorization', `Bearer ${staffToken}`)
      .expect(403);
  });

  // ── Families ────────────────────────────────────────────────────────

  it("GET /families includes a family the caller is a member of, with myRole set to the member's role", async () => {
    const { user: owner } = await createOwner();
    const family = await dataSource.getRepository(Family).save(
      dataSource.getRepository(Family).create({
        accountId: owner.id,
        name: 'MyRole Test Family',
      }),
    );
    const memberUser = await createUser('FamilyMemberUser');
    await dataSource.getRepository(FamilyMember).save(
      dataSource.getRepository(FamilyMember).create({
        family_id: family.id,
        account_id: memberUser.id,
        name: 'Linked Adult',
        role: FamilyMemberRole.ADULT,
      }),
    );
    const memberToken = await mintAccessToken(memberUser.id);

    const res = await request(app.getHttpServer())
      .get('/families')
      .set('Authorization', `Bearer ${memberToken}`)
      .expect(200);
    const row = (res.body as Array<{ id: string; myRole: string }>).find(
      (f) => f.id === family.id,
    );
    expect(row).toBeDefined();
    expect(row?.myRole).toBe(FamilyMemberRole.ADULT);
  });

  it('owner cannot leave their own family', async () => {
    const { user: owner, token } = await createOwner();
    const family = await dataSource.getRepository(Family).save(
      dataSource.getRepository(Family).create({
        accountId: owner.id,
        name: 'Owner Cannot Leave Family',
      }),
    );

    await request(app.getHttpServer())
      .post(`/families/${family.id}/leave`)
      .set('Authorization', `Bearer ${token}`)
      .expect(400);
  });

  it('an adult member can leave a family, and loses access afterward', async () => {
    const { user: owner } = await createOwner();
    const family = await dataSource.getRepository(Family).save(
      dataSource.getRepository(Family).create({
        accountId: owner.id,
        name: 'Adult Leave Family',
      }),
    );
    const memberUser = await createUser('LeavingAdult');
    const member = await dataSource.getRepository(FamilyMember).save(
      dataSource.getRepository(FamilyMember).create({
        family_id: family.id,
        account_id: memberUser.id,
        name: 'Leaving Adult',
        role: FamilyMemberRole.ADULT,
      }),
    );
    const memberToken = await mintAccessToken(memberUser.id);

    await request(app.getHttpServer())
      .post(`/families/${family.id}/leave`)
      .set('Authorization', `Bearer ${memberToken}`)
      .expect(204);

    const memberAfter = await dataSource
      .getRepository(FamilyMember)
      .findOne({ where: { id: member.id } });
    expect(memberAfter).toBeNull();

    await request(app.getHttpServer())
      .get(`/families/${family.id}/budgets`)
      .set('Authorization', `Bearer ${memberToken}`)
      .expect(403);
  });

  it('the last admin-role member cannot leave a family without transferring admin first', async () => {
    const { user: owner } = await createOwner();
    const family = await dataSource.getRepository(Family).save(
      dataSource.getRepository(Family).create({
        accountId: owner.id,
        name: 'Last Admin Family',
      }),
    );
    const adminUser = await createUser('SoleAdmin');
    const adminMember = await dataSource.getRepository(FamilyMember).save(
      dataSource.getRepository(FamilyMember).create({
        family_id: family.id,
        account_id: adminUser.id,
        name: 'Sole Admin',
        role: FamilyMemberRole.ADMIN,
      }),
    );
    const adminToken = await mintAccessToken(adminUser.id);

    await request(app.getHttpServer())
      .post(`/families/${family.id}/leave`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(400);

    // Promote a second member to admin — now the sole admin can leave.
    const secondUser = await createUser('SecondAdmin');
    await dataSource.getRepository(FamilyMember).save(
      dataSource.getRepository(FamilyMember).create({
        family_id: family.id,
        account_id: secondUser.id,
        name: 'Second Admin',
        role: FamilyMemberRole.ADMIN,
      }),
    );

    await request(app.getHttpServer())
      .post(`/families/${family.id}/leave`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(204);

    const adminAfter = await dataSource
      .getRepository(FamilyMember)
      .findOne({ where: { id: adminMember.id } });
    expect(adminAfter).toBeNull();
  });

  it('a child member can leave their own family (self-removal is allowed despite the default child-write block)', async () => {
    const { user: owner } = await createOwner();
    const family = await dataSource.getRepository(Family).save(
      dataSource.getRepository(Family).create({
        accountId: owner.id,
        name: 'Child Leave Family',
      }),
    );
    const childUser = await createUser('LeavingChild');
    await dataSource.getRepository(FamilyMember).save(
      dataSource.getRepository(FamilyMember).create({
        family_id: family.id,
        account_id: childUser.id,
        name: 'Leaving Child',
        role: FamilyMemberRole.CHILD,
      }),
    );
    const childToken = await mintAccessToken(childUser.id);

    await request(app.getHttpServer())
      .post(`/families/${family.id}/leave`)
      .set('Authorization', `Bearer ${childToken}`)
      .expect(204);
  });
});
