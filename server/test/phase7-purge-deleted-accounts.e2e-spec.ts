import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { ConfigType } from '@nestjs/config';
import { DataSource } from 'typeorm';
import request from 'supertest';
import { App } from 'supertest/types';
import * as bcrypt from 'bcrypt';
import { AppModule } from '../src/app.module';
import adminJwtConfiguration from '../src/config/admin-jwt.config';
import { User } from '../src/auth/entities/auth.entity';
import { RegistrationStatus } from '../src/auth/enums';
import { Plan } from '../src/plans/entities/plan.entity';
import {
  PlanType,
  BillingCycle,
  SubscriptionStatus,
} from '../src/subscription/enums';
import { Subscription } from '../src/subscription/entities/subscription.entity';
import {
  SubscriptionEvent,
  SubscriptionEventType,
} from '../src/subscription/entities/subscription-event.entity';
import { Payment } from '../src/payments/entities/payment.entity';
import { PaymentStatus, PaymentGateway } from '../src/payments/enums';
import {
  Business,
  BusinessStatus,
} from '../src/businesses/entities/business.entity';
import { Family, FamilyStatus } from '../src/families/entities/family.entity';
import { Staff, StaffStatus } from '../src/staff/entities/staff.entity';
import { AuditLog } from '../src/audit-logs/entities/audit-log.entity';
import { PurgeDeletedAccountsJob } from '../src/jobs/purge-deleted-accounts.job';
import { getAccountPurgeDays } from '../src/jobs/account-purge.config';
import {
  SYSTEM_ACTOR_ID,
  SYSTEM_SUSPENSION_REASON_ACCOUNT_DELETED,
} from '../src/common/constants/system-actor.const';
import { PlatformAdmin } from '../src/admin-auth/entities/platform-admin.entity';
import { AdminRole } from '../src/admin-rbac/entities/admin-role.entity';
import { AdminRoleName } from '../src/admin-rbac/enums';
import { truncateTestDataStandalone } from './utils/db-cleanup';

/**
 * The purge-plan requirements approved alongside Phase 7:
 *  1. dryRun reports what would happen without touching anything.
 *  2. Restore during the grace period reactivates only the workspaces
 *     that soft-delete itself suspended (see
 *     AdminAccountsService.softDelete/restoreAccount).
 *  3. A real purge anonymizes payments/subscriptions/subscription_events/
 *     audit_logs (kept, unlinked) while hard-deleting owned
 *     businesses/families, and never touches a workspace or staff
 *     membership that isn't the purged account's own.
 */
describe('Phase 7: purgeDeletedAccounts job (e2e)', () => {
  let app: INestApplication<App>;
  let dataSource: DataSource;
  let jwtService: JwtService;
  let adminJwtConfig: ConfigType<typeof adminJwtConfiguration>;
  let purgeJob: PurgeDeletedAccountsJob;

  let freePlan: Plan;

  const createdUserIds: string[] = [];
  const createdAdminIds: string[] = [];
  const createdBusinessIds: string[] = [];
  const createdFamilyIds: string[] = [];
  const roleIds = new Map<AdminRoleName, string>();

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
    adminJwtConfig = moduleFixture.get(adminJwtConfiguration.KEY);
    purgeJob = moduleFixture.get(PurgeDeletedAccountsJob);

    const planRepo = dataSource.getRepository(Plan);
    freePlan = await planRepo.save(
      planRepo.create({
        type: PlanType.FREE,
        name: 'Free',
        priceMonthly: 0,
        priceYearly: 0,
      }),
    );

    const roleRepo = dataSource.getRepository(AdminRole);
    for (const roleName of Object.values(AdminRoleName)) {
      let role = await roleRepo.findOne({ where: { name: roleName } });
      if (!role) {
        role = await roleRepo.save(roleRepo.create({ name: roleName }));
      }
      roleIds.set(roleName, role.id);
    }
  });

  afterAll(async () => {
    if (createdBusinessIds.length) {
      await dataSource
        .getRepository(Business)
        .delete(createdBusinessIds)
        .catch(() => undefined);
    }
    if (createdFamilyIds.length) {
      await dataSource
        .getRepository(Family)
        .delete(createdFamilyIds)
        .catch(() => undefined);
    }
    if (createdAdminIds.length) {
      await dataSource
        .getRepository(PlatformAdmin)
        .delete(createdAdminIds)
        .catch(() => undefined);
    }
    if (createdUserIds.length) {
      await dataSource
        .getRepository(User)
        .delete(createdUserIds)
        .catch(() => undefined);
    }
    await app.close();
    await truncateTestDataStandalone();
  });

  async function createAdminToken(roleName: AdminRoleName): Promise<string> {
    const adminRepo = dataSource.getRepository(PlatformAdmin);
    const admin = await adminRepo.save(
      adminRepo.create({
        email: `purge-${roleName.toLowerCase()}-${Date.now()}-${Math.random().toString(36).slice(2)}@hisabkitab.local`,
        passwordHash: await bcrypt.hash('irrelevant-not-used', 10),
        fullName: `Purge Test ${roleName} Admin`,
        roleId: roleIds.get(roleName)!,
        mfaEnabled: false,
        isActive: true,
      }),
    );
    createdAdminIds.push(admin.id);

    return jwtService.signAsync(
      {
        sub: admin.id,
        email: admin.email,
        roleId: admin.roleId,
        stage: 'authenticated',
      },
      {
        secret: adminJwtConfig.accessSecret,
        expiresIn: '15m',
        audience: adminJwtConfig.audience,
        issuer: adminJwtConfig.issuer,
        algorithm: 'HS256',
      },
    );
  }

  async function createUser(emailPrefix: string): Promise<User> {
    const userRepo = dataSource.getRepository(User);
    const user = await userRepo.save(
      userRepo.create({
        email: `${emailPrefix}-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`,
        fullName: 'Purge Test User',
        passwordHash: await bcrypt.hash('Test1234!', 10),
        isVerified: true,
        isActive: true,
        registrationStatus: RegistrationStatus.COMPLETED,
      }),
    );
    createdUserIds.push(user.id);
    return user;
  }

  /** Soft-deletes directly and backdates deletedAt past the purge cutoff — the job's own eligibility re-check only cares about that column. */
  async function softDeleteAndBackdate(userId: string): Promise<void> {
    const purgeDays = getAccountPurgeDays();
    const longAgo = new Date(
      Date.now() - (purgeDays + 5) * 24 * 60 * 60 * 1000,
    );
    await dataSource.getRepository(User).update(
      { id: userId },
      {
        deletedAt: longAgo,
        deletedReason: 'purge test fixture',
        deletedBy: SYSTEM_ACTOR_ID,
      },
    );
  }

  it('dryRun via the admin endpoint reports per-account counts without deleting or suspending anything', async () => {
    const owner = await createUser('purge-dryrun');
    const business = await dataSource.getRepository(Business).save(
      dataSource.getRepository(Business).create({
        accountId: owner.id,
        name: 'Dry Run Business',
      }),
    );
    createdBusinessIds.push(business.id);
    const staff = await dataSource.getRepository(Staff).save(
      dataSource.getRepository(Staff).create({
        businessId: business.id,
        name: 'Dry Run Staff',
        status: StaffStatus.ACTIVE,
      }),
    );
    const family = await dataSource.getRepository(Family).save(
      dataSource.getRepository(Family).create({
        accountId: owner.id,
        name: 'Dry Run Family',
      }),
    );
    createdFamilyIds.push(family.id);

    await softDeleteAndBackdate(owner.id);

    const superToken = await createAdminToken(AdminRoleName.SUPER_ADMIN);
    const res = await request(app.getHttpServer())
      .post('/api/admin/v1/system/jobs/purgeDeletedAccounts/run')
      .set('Authorization', `Bearer ${superToken}`)
      .send({ dryRun: true })
      .expect(201);

    const body = res.body as {
      details: {
        dryRun: boolean;
        purged: Array<{
          purged: boolean;
          dryRun?: boolean;
          counts: { businesses: number; families: number; staff: number };
        }>;
      };
    };
    expect(body.details.dryRun).toBe(true);
    const entry = body.details.purged.find(
      (p) => p.counts.businesses === 1 && p.counts.families === 1,
    );
    expect(entry).toBeDefined();
    expect(entry!.purged).toBe(false);
    expect(entry!.dryRun).toBe(true);
    expect(entry!.counts.staff).toBe(1);

    // Nothing touched: account, business, family, staff all untouched.
    const userAfter = await dataSource
      .getRepository(User)
      .findOneOrFail({ where: { id: owner.id } });
    expect(userAfter.deletedAt).not.toBeNull();

    const businessAfter = await dataSource
      .getRepository(Business)
      .findOneOrFail({ where: { id: business.id } });
    expect(businessAfter.status).toBe(BusinessStatus.ACTIVE);

    const staffAfter = await dataSource
      .getRepository(Staff)
      .findOneOrFail({ where: { id: staff.id } });
    expect(staffAfter.status).toBe(StaffStatus.ACTIVE);
  });

  it('restore during the grace period reactivates only the workspaces suspended by soft-delete', async () => {
    const owner = await createUser('purge-restore');
    const superToken = await createAdminToken(AdminRoleName.SUPER_ADMIN);

    const business = await dataSource.getRepository(Business).save(
      dataSource.getRepository(Business).create({
        accountId: owner.id,
        name: 'Restore Grace Business',
      }),
    );
    createdBusinessIds.push(business.id);
    const family = await dataSource.getRepository(Family).save(
      dataSource.getRepository(Family).create({
        accountId: owner.id,
        name: 'Restore Grace Family',
      }),
    );
    createdFamilyIds.push(family.id);

    // A separately, admin-suspended business — must survive the
    // restore untouched (it wasn't suspended BY the soft-delete).
    const adminSuspendedBusiness = await dataSource
      .getRepository(Business)
      .save(
        dataSource.getRepository(Business).create({
          accountId: owner.id,
          name: 'Admin Suspended Business',
          status: BusinessStatus.SUSPENDED,
          suspendedAt: new Date(),
          suspendedReason: 'fraud review',
        }),
      );
    createdBusinessIds.push(adminSuspendedBusiness.id);

    await request(app.getHttpServer())
      .post(`/api/admin/v1/accounts/${owner.id}/soft-delete`)
      .set('Authorization', `Bearer ${superToken}`)
      .send({ reason: 'purge-plan restore test' })
      .expect(201);

    const businessAfterDelete = await dataSource
      .getRepository(Business)
      .findOneOrFail({ where: { id: business.id } });
    expect(businessAfterDelete.status).toBe(BusinessStatus.SUSPENDED);
    expect(businessAfterDelete.suspendedReason).toBe(
      SYSTEM_SUSPENSION_REASON_ACCOUNT_DELETED,
    );
    expect(businessAfterDelete.suspendedBy).toBe(SYSTEM_ACTOR_ID);

    const familyAfterDelete = await dataSource
      .getRepository(Family)
      .findOneOrFail({ where: { id: family.id } });
    expect(familyAfterDelete.status).toBe(FamilyStatus.SUSPENDED);
    expect(familyAfterDelete.suspendedReason).toBe(
      SYSTEM_SUSPENSION_REASON_ACCOUNT_DELETED,
    );

    const adminSuspendedAfterDelete = await dataSource
      .getRepository(Business)
      .findOneOrFail({ where: { id: adminSuspendedBusiness.id } });
    expect(adminSuspendedAfterDelete.suspendedReason).toBe('fraud review');

    await request(app.getHttpServer())
      .post(`/api/admin/v1/accounts/${owner.id}/restore`)
      .set('Authorization', `Bearer ${superToken}`)
      .expect(201);

    const businessAfterRestore = await dataSource
      .getRepository(Business)
      .findOneOrFail({ where: { id: business.id } });
    expect(businessAfterRestore.status).toBe(BusinessStatus.ACTIVE);
    expect(businessAfterRestore.suspendedReason).toBeNull();
    expect(businessAfterRestore.suspendedBy).toBeNull();

    const familyAfterRestore = await dataSource
      .getRepository(Family)
      .findOneOrFail({ where: { id: family.id } });
    expect(familyAfterRestore.status).toBe(FamilyStatus.ACTIVE);

    // The admin-suspended business must NOT have been reactivated by
    // the restore — it was never suspended for the ACCOUNT_DELETED
    // reason.
    const adminSuspendedAfterRestore = await dataSource
      .getRepository(Business)
      .findOneOrFail({ where: { id: adminSuspendedBusiness.id } });
    expect(adminSuspendedAfterRestore.status).toBe(BusinessStatus.SUSPENDED);
    expect(adminSuspendedAfterRestore.suspendedReason).toBe('fraud review');

    const userAfterRestore = await dataSource
      .getRepository(User)
      .findOneOrFail({ where: { id: owner.id } });
    expect(userAfterRestore.deletedAt).toBeNull();
  });

  it('a real purge run anonymizes payments/subscriptions/subscription_events/audit_logs, hard-deletes owned businesses/families, and leaves staff at other businesses intact', async () => {
    const purgedOwner = await createUser('purge-real');
    const otherOwner = await createUser('purge-real-other');
    const sharedStaffAccount = await createUser('purge-real-staff');

    const purgedBusiness = await dataSource.getRepository(Business).save(
      dataSource.getRepository(Business).create({
        accountId: purgedOwner.id,
        name: 'To Be Purged Business',
      }),
    );
    createdBusinessIds.push(purgedBusiness.id);
    const purgedFamily = await dataSource.getRepository(Family).save(
      dataSource.getRepository(Family).create({
        accountId: purgedOwner.id,
        name: 'To Be Purged Family',
      }),
    );
    createdFamilyIds.push(purgedFamily.id);

    const otherBusiness = await dataSource.getRepository(Business).save(
      dataSource.getRepository(Business).create({
        accountId: otherOwner.id,
        name: 'Unrelated Surviving Business',
      }),
    );
    createdBusinessIds.push(otherBusiness.id);

    // The same real person works at both businesses — purging the
    // first owner's account must only remove their staff row at the
    // business actually being deleted.
    const staffAtPurgedBusiness = await dataSource.getRepository(Staff).save(
      dataSource.getRepository(Staff).create({
        businessId: purgedBusiness.id,
        accountId: sharedStaffAccount.id,
        name: 'Shared Staff',
        status: StaffStatus.ACTIVE,
      }),
    );
    const staffAtOtherBusiness = await dataSource.getRepository(Staff).save(
      dataSource.getRepository(Staff).create({
        businessId: otherBusiness.id,
        accountId: sharedStaffAccount.id,
        name: 'Shared Staff',
        status: StaffStatus.ACTIVE,
      }),
    );

    const subscription = await dataSource.getRepository(Subscription).save(
      dataSource.getRepository(Subscription).create({
        accountId: purgedOwner.id,
        planId: freePlan.id,
        billingCycle: BillingCycle.MONTHLY,
        status: SubscriptionStatus.ACTIVE,
        startsAt: new Date(),
        expiresAt: new Date(Date.now() + 300 * 24 * 60 * 60 * 1000),
      }),
    );
    const payment = await dataSource.getRepository(Payment).save(
      dataSource.getRepository(Payment).create({
        accountId: purgedOwner.id,
        subscriptionId: subscription.id,
        planId: freePlan.id,
        billingCycle: BillingCycle.MONTHLY,
        gateway: PaymentGateway.ESEWA,
        orderId: `purge-real-${Date.now()}`,
        gatewayTxnId: `ref-purge-real-${Date.now()}`,
        amount: 2499,
        currency: 'NPR',
        status: PaymentStatus.COMPLETED,
        verifiedAt: new Date(),
      }),
    );
    const subscriptionEvent = await dataSource
      .getRepository(SubscriptionEvent)
      .save(
        dataSource.getRepository(SubscriptionEvent).create({
          subscriptionId: subscription.id,
          accountId: purgedOwner.id,
          eventType: SubscriptionEventType.PLAN_CHANGED,
          fromPlanId: null,
          toPlanId: freePlan.id,
        }),
      );
    const auditLog = await dataSource.getRepository(AuditLog).save(
      dataSource.getRepository(AuditLog).create({
        actorId: purgedOwner.id,
        action: 'LOGIN',
      }),
    );

    await softDeleteAndBackdate(purgedOwner.id);

    const outcome = await purgeJob.execute(false);
    expect(outcome.details).toBeDefined();
    const details = outcome.details as {
      purged: Array<{ purged: boolean }>;
    };
    expect(details.purged.some((p) => p.purged)).toBe(true);

    // The account itself is gone.
    const userAfter = await dataSource
      .getRepository(User)
      .findOne({ where: { id: purgedOwner.id } });
    expect(userAfter).toBeNull();
    createdUserIds.splice(createdUserIds.indexOf(purgedOwner.id), 1);

    // Owned business/family hard-deleted...
    const businessAfter = await dataSource
      .getRepository(Business)
      .findOne({ where: { id: purgedBusiness.id } });
    expect(businessAfter).toBeNull();
    createdBusinessIds.splice(createdBusinessIds.indexOf(purgedBusiness.id), 1);

    const familyAfter = await dataSource
      .getRepository(Family)
      .findOne({ where: { id: purgedFamily.id } });
    expect(familyAfter).toBeNull();
    createdFamilyIds.splice(createdFamilyIds.indexOf(purgedFamily.id), 1);

    // ...cascading its staff row...
    const staffAtPurgedAfter = await dataSource
      .getRepository(Staff)
      .findOne({ where: { id: staffAtPurgedBusiness.id } });
    expect(staffAtPurgedAfter).toBeNull();

    // ...but the SAME person's staff row at the unrelated, still-owned
    // business survives untouched.
    const staffAtOtherAfter = await dataSource
      .getRepository(Staff)
      .findOneOrFail({ where: { id: staffAtOtherBusiness.id } });
    expect(staffAtOtherAfter.accountId).toBe(sharedStaffAccount.id);

    const otherBusinessAfter = await dataSource
      .getRepository(Business)
      .findOneOrFail({ where: { id: otherBusiness.id } });
    expect(otherBusinessAfter.status).toBe(BusinessStatus.ACTIVE);

    // Payment kept, anonymized — amount/orderId/gatewayTxnId intact
    // for accounting, accountId nulled via ON DELETE SET NULL.
    const paymentAfter = await dataSource
      .getRepository(Payment)
      .findOneOrFail({ where: { id: payment.id } });
    expect(paymentAfter.accountId).toBeNull();
    expect(paymentAfter.orderId).toBe(payment.orderId);
    expect(paymentAfter.gatewayTxnId).toBe(payment.gatewayTxnId);
    expect(Number(paymentAfter.amount)).toBe(2499);
    expect(paymentAfter.status).toBe(PaymentStatus.COMPLETED);

    // Subscription kept, anonymized the same way.
    const subscriptionAfter = await dataSource
      .getRepository(Subscription)
      .findOneOrFail({ where: { id: subscription.id } });
    expect(subscriptionAfter.accountId).toBeNull();

    // subscription_events anonymized via explicit UPDATE (no FK to
    // drive it automatically).
    const eventAfter = await dataSource
      .getRepository(SubscriptionEvent)
      .findOneOrFail({ where: { id: subscriptionEvent.id } });
    expect(eventAfter.accountId).toBeNull();

    // audit_logs anonymized the same way.
    const auditLogAfter = await dataSource
      .getRepository(AuditLog)
      .findOneOrFail({ where: { id: auditLog.id } });
    expect(auditLogAfter.actorId).toBeNull();
  });
});
