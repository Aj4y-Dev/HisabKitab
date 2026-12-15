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
import { Staff, StaffStatus } from '../src/staff/entities/staff.entity';
import { Family } from '../src/families/entities/family.entity';
import {
  FamilyMember,
  FamilyMemberStatus,
} from '../src/family-members/entities/family-member.entity';
import { MailService } from '../src/common/mail/mail.service';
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
 * backend-gaps.md #30 (family-member "invite to link account") and #34
 * (unifying it with the staff invite flow behind one /invite/:token
 * contract with a type discriminant, decline, and real state tracking).
 */
describe('Unified invite flow: staff + family-member (e2e)', () => {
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

  async function createUser(email: string): Promise<User> {
    return dataSource.getRepository(User).save(
      dataSource.getRepository(User).create({
        email,
        fullName: 'Invite Flow User',
        passwordHash: await bcrypt.hash('Test1234!', 10),
        isVerified: true,
        isActive: true,
        registrationStatus: RegistrationStatus.COMPLETED,
      }),
    );
  }

  async function createOwner(email: string): Promise<User> {
    const user = await createUser(email);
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
    return user;
  }

  it('family-member invite: a tracked-only member claims their own account through the same /invite/:token flow staff use', async () => {
    const owner = await createOwner(`fam-owner-${Date.now()}@example.com`);
    const ownerToken = await mintAccessToken(owner.id);

    const family = await dataSource.getRepository(Family).save(
      dataSource.getRepository(Family).create({
        accountId: owner.id,
        name: 'Unified Invite Family',
      }),
    );

    const memberNoContact = await dataSource.getRepository(FamilyMember).save(
      dataSource.getRepository(FamilyMember).create({
        family_id: family.id,
        name: 'No Contact Member',
      }),
    );

    // 400 without email or phone on file.
    await request(app.getHttpServer())
      .post(`/families/${family.id}/members/${memberNoContact.id}/invite`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(400);

    const memberEmail = `claimant-${Date.now()}@example.com`;
    const member = await dataSource.getRepository(FamilyMember).save(
      dataSource.getRepository(FamilyMember).create({
        family_id: family.id,
        name: 'Claimant Member',
        email: memberEmail,
      }),
    );

    const mailService = app.get(MailService);
    const sendSpy = jest
      .spyOn(mailService, 'sendFamilyMemberInvite')
      .mockResolvedValue(undefined);

    await request(app.getHttpServer())
      .post(`/families/${family.id}/members/${member.id}/invite`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(201);
    expect(sendSpy).toHaveBeenCalledTimes(1);
    const rawToken = sendSpy.mock.calls[0][1].split('/').pop()!;

    const resolveRes = await request(app.getHttpServer())
      .get(`/invite/${rawToken}`)
      .expect(200);
    expect(resolveRes.body).toMatchObject({
      type: 'family_member',
      state: 'pending',
      workspaceId: family.id,
      workspaceName: 'Unified Invite Family',
    });

    const claimant = await createUser(memberEmail);
    const claimantToken = await mintAccessToken(claimant.id);

    const acceptRes = await request(app.getHttpServer())
      .post(`/invite/${rawToken}/accept`)
      .set('Authorization', `Bearer ${claimantToken}`)
      .expect(201);
    expect(acceptRes.body).toMatchObject({
      type: 'family_member',
      workspaceId: family.id,
    });

    const memberRow = await dataSource
      .getRepository(FamilyMember)
      .findOneOrFail({ where: { id: member.id } });
    expect(memberRow.account_id).toBe(claimant.id);
    expect(memberRow.status).toBe(FamilyMemberStatus.ACTIVE);

    sendSpy.mockRestore();
  });

  it('a declined invite reports state: "declined" and can no longer be accepted', async () => {
    const owner = await createOwner(`decline-owner-${Date.now()}@example.com`);
    const ownerToken = await mintAccessToken(owner.id);

    const businessRes = await request(app.getHttpServer())
      .post('/businesses')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ name: 'Decline Flow Biz' })
      .expect(201);
    const businessId = (businessRes.body as { id: string }).id;

    const mailService = app.get(MailService);
    const sendSpy = jest
      .spyOn(mailService, 'sendStaffInvite')
      .mockResolvedValue(undefined);

    const declineEmail = `decliner-${Date.now()}@example.com`;
    await request(app.getHttpServer())
      .post(`/businesses/${businessId}/staff/invite`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ email: declineEmail, role: 'CASHIER' })
      .expect(201);
    const rawToken = sendSpy.mock.calls[0][1].split('/').pop()!;

    await request(app.getHttpServer())
      .post(`/invite/${rawToken}/decline`)
      .expect(201);

    const resolveRes = await request(app.getHttpServer())
      .get(`/invite/${rawToken}`)
      .expect(200);
    expect((resolveRes.body as { state: string }).state).toBe('declined');

    const decliner = await createUser(declineEmail);
    const declinerToken = await mintAccessToken(decliner.id);
    await request(app.getHttpServer())
      .post(`/invite/${rawToken}/accept`)
      .set('Authorization', `Bearer ${declinerToken}`)
      .expect(400);

    // Declining again is rejected too (not silently idempotent).
    await request(app.getHttpServer())
      .post(`/invite/${rawToken}/decline`)
      .expect(400);

    sendSpy.mockRestore();
  });

  it('accepting an invite to a workspace the caller already belongs to is rejected (409 ALREADY_MEMBER)', async () => {
    const owner = await createOwner(`already-owner-${Date.now()}@example.com`);
    const ownerToken = await mintAccessToken(owner.id);

    const businessRes = await request(app.getHttpServer())
      .post('/businesses')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ name: 'Already Member Biz' })
      .expect(201);
    const businessId = (businessRes.body as { id: string }).id;

    const existingMemberEmail = `existing-${Date.now()}@example.com`;
    const existingMember = await createUser(existingMemberEmail);
    await dataSource.getRepository(Staff).save(
      dataSource.getRepository(Staff).create({
        businessId,
        accountId: existingMember.id,
        name: 'Existing Staff',
        status: StaffStatus.ACTIVE,
      }),
    );

    const mailService = app.get(MailService);
    const sendSpy = jest
      .spyOn(mailService, 'sendStaffInvite')
      .mockResolvedValue(undefined);

    // A second, separate invite to the SAME business, addressed to the
    // same person's email (e.g. the owner meant to invite them again
    // under a different role).
    await request(app.getHttpServer())
      .post(`/businesses/${businessId}/staff/invite`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ email: existingMemberEmail, role: 'MANAGER' })
      .expect(201);
    const rawToken = sendSpy.mock.calls[0][1].split('/').pop()!;

    const existingMemberToken = await mintAccessToken(existingMember.id);
    const res = await request(app.getHttpServer())
      .post(`/invite/${rawToken}/accept`)
      .set('Authorization', `Bearer ${existingMemberToken}`)
      .expect(409);
    expect((res.body as { code: string }).code).toBe('ALREADY_MEMBER');

    sendSpy.mockRestore();
  });

  it('an unknown token resolves to state: "invalid" (200, not 400) and an expired one to state: "expired"', async () => {
    const unknownRes = await request(app.getHttpServer())
      .get('/invite/not-a-real-token')
      .expect(200);
    expect((unknownRes.body as { state: string }).state).toBe('invalid');

    const owner = await createOwner(`expired-owner-${Date.now()}@example.com`);
    const ownerToken = await mintAccessToken(owner.id);
    const businessRes = await request(app.getHttpServer())
      .post('/businesses')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ name: 'Expired Invite Biz' })
      .expect(201);
    const businessId = (businessRes.body as { id: string }).id;

    const mailService = app.get(MailService);
    const sendSpy = jest
      .spyOn(mailService, 'sendStaffInvite')
      .mockResolvedValue(undefined);
    await request(app.getHttpServer())
      .post(`/businesses/${businessId}/staff/invite`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ email: `expiring-${Date.now()}@example.com`, role: 'CASHIER' })
      .expect(201);
    const rawToken = sendSpy.mock.calls[0][1].split('/').pop()!;
    sendSpy.mockRestore();

    const staffRepo = dataSource.getRepository(Staff);
    const staffRow = await staffRepo.findOneOrFail({
      where: { businessId },
    });
    await staffRepo.update(staffRow.id, {
      inviteTokenExpires: new Date(Date.now() - 1000),
    });

    const res = await request(app.getHttpServer())
      .get(`/invite/${rawToken}`)
      .expect(200);
    expect((res.body as { state: string }).state).toBe('expired');
  });
});
