import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { ConfigType } from '@nestjs/config';
import { DataSource } from 'typeorm';
import request from 'supertest';
import { App } from 'supertest/types';
import * as bcrypt from 'bcrypt';
import { randomUUID } from 'crypto';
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
import { Payment } from '../src/payments/entities/payment.entity';
import { PaymentStatus, PaymentGateway } from '../src/payments/enums';
import { EsewaGatewayService } from '../src/payments/gateways/esewa-gateway.service';
import { Notification } from '../src/notifications/entities/notification.entity';
import { TrialReminderSent } from '../src/jobs/entities/trial-reminder-sent.entity';
import { JobRun, JobRunStatus } from '../src/jobs/entities/job-run.entity';
import { JobLock } from '../src/jobs/entities/job-lock.entity';
import { JobLockService } from '../src/jobs/job-lock.service';
import { JobRunnerService } from '../src/jobs/job-runner.service';
import { ExpireSubscriptionsJob } from '../src/jobs/expire-subscriptions.job';
import { TrialEndingRemindersJob } from '../src/jobs/trial-ending-reminders.job';
import { ReconcilePendingPaymentsJob } from '../src/jobs/reconcile-pending-payments.job';
import { JobName } from '../src/jobs/job-names';
import { PlatformAdmin } from '../src/admin-auth/entities/platform-admin.entity';
import { AdminRole } from '../src/admin-rbac/entities/admin-role.entity';
import { AdminRoleName } from '../src/admin-rbac/enums';
import { truncateTestDataStandalone } from './utils/db-cleanup';

/**
 * Phase 7: scheduled jobs. JOBS_ENABLED defaults to false under
 * NODE_ENV=test (see src/jobs/jobs-enabled.util.ts), so none of the
 * @Cron handlers in SchedulerService ever fire during this suite —
 * every test below calls a job's execute() or the registry/admin
 * endpoints directly instead.
 */
describe('Phase 7: Scheduled jobs (e2e)', () => {
  let app: INestApplication<App>;
  let dataSource: DataSource;
  let jwtService: JwtService;
  let adminJwtConfig: ConfigType<typeof adminJwtConfiguration>;

  let freePlan: Plan;
  let proPlan: Plan;
  let jobLockService: JobLockService;
  let jobRunnerService: JobRunnerService;
  let expireSubscriptionsJob: ExpireSubscriptionsJob;
  let trialEndingRemindersJob: TrialEndingRemindersJob;
  let reconcilePendingPaymentsJob: ReconcilePendingPaymentsJob;
  let esewaGateway: EsewaGatewayService;

  const createdUserIds: string[] = [];
  const createdAdminIds: string[] = [];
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
    jobLockService = moduleFixture.get(JobLockService);
    jobRunnerService = moduleFixture.get(JobRunnerService);
    expireSubscriptionsJob = moduleFixture.get(ExpireSubscriptionsJob);
    trialEndingRemindersJob = moduleFixture.get(TrialEndingRemindersJob);
    reconcilePendingPaymentsJob = moduleFixture.get(
      ReconcilePendingPaymentsJob,
    );
    esewaGateway = moduleFixture.get(EsewaGatewayService);

    const planRepo = dataSource.getRepository(Plan);
    freePlan = await planRepo.save(
      planRepo.create({
        type: PlanType.FREE,
        name: 'Free',
        priceMonthly: 0,
        priceYearly: 0,
      }),
    );
    proPlan = await planRepo.save(
      planRepo.create({
        type: PlanType.PRO,
        name: 'Pro',
        priceMonthly: 2499,
        priceYearly: 24999,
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

  afterEach(() => {
    jest.restoreAllMocks();
  });

  afterAll(async () => {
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
        email: `phase7-${roleName.toLowerCase()}-${Date.now()}-${Math.random().toString(36).slice(2)}@hisabkitab.local`,
        passwordHash: await bcrypt.hash('irrelevant-not-used', 10),
        fullName: `Phase 7 ${roleName} Admin`,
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

  async function createUser(): Promise<string> {
    const userRepo = dataSource.getRepository(User);
    const user = await userRepo.save(
      userRepo.create({
        email: `phase7-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`,
        fullName: 'Phase 7 Test User',
        passwordHash: await bcrypt.hash('Test1234!', 10),
        isVerified: true,
        isActive: true,
        registrationStatus: RegistrationStatus.COMPLETED,
      }),
    );
    createdUserIds.push(user.id);
    return user.id;
  }

  it('the lock prevents two concurrent holders of the same key — only one acquires', async () => {
    // Deterministic rather than racing real job timing: what actually
    // guarantees correctness is that first's ACQUIRE commits (and
    // isn't released) before second's ACQUIRE reaches Postgres —
    // Postgres itself then serializes the two UPDATEs on the row, so
    // the second to execute always sees the first's committed state.
    // Client-side round trips against this (remote, pooled) DB have
    // been observed to occasionally spike past 500ms under connection
    // contention, so first's held-work duration here (3s) is set well
    // beyond that, and both calls fire with no artificial stagger —
    // maximizing the window rather than trying to thread a narrow one.
    const lockKey = `test-lock-${Date.now()}`;
    const leaseMs = 60_000;

    const [first, second] = await Promise.all([
      jobLockService.withLock(lockKey, leaseMs, async () => {
        await new Promise((resolve) => setTimeout(resolve, 3000));
        return 'first';
      }),
      jobLockService.withLock(lockKey, leaseMs, () =>
        Promise.resolve('second'),
      ),
    ]);

    const results = [first, second];
    const winners = results.filter((r) => r.acquired);
    const losers = results.filter((r) => !r.acquired);
    expect(winners).toHaveLength(1);
    expect(losers).toHaveLength(1);
    expect(winners[0].result).toBe(winners[0] === first ? 'first' : 'second');

    // The lock is fully released afterward — a third, later call can
    // still acquire it.
    const third = await jobLockService.withLock(lockKey, leaseMs, () =>
      Promise.resolve('third'),
    );
    expect(third.acquired).toBe(true);
  }, 15000);

  it('a stale lock (expired lockedUntil, different ownerId) does not block the next run; a live lock does', async () => {
    const lockKey = `test-stale-lock-${Date.now()}`;
    const jobLockRepo = dataSource.getRepository(JobLock);

    // Seeded by a different, already-expired holder — must be
    // reclaimable.
    await jobLockRepo.save(
      jobLockRepo.create({
        jobName: lockKey,
        ownerId: randomUUID(),
        lockedUntil: new Date(Date.now() - 60_000),
      }),
    );

    const staleAttempt = await jobLockService.withLock(lockKey, 60_000, () =>
      Promise.resolve('ran-after-stale'),
    );
    expect(staleAttempt.acquired).toBe(true);
    expect(staleAttempt.result).toBe('ran-after-stale');

    // Immediately re-seed a LIVE lock (held by someone else, lease not
    // yet expired) — must block.
    await jobLockRepo.save(
      jobLockRepo.create({
        jobName: lockKey,
        ownerId: randomUUID(),
        lockedUntil: new Date(Date.now() + 60_000),
      }),
    );

    const liveAttempt = await jobLockService.withLock(lockKey, 60_000, () =>
      Promise.resolve('should-not-run'),
    );
    expect(liveAttempt.acquired).toBe(false);
    expect(liveAttempt.result).toBeUndefined();
  });

  it('JobRunnerService records SKIPPED (never throws) when the lock is already held', async () => {
    const before = await dataSource.getRepository(JobRun).count();

    jest.spyOn(jobLockService, 'withLock').mockResolvedValueOnce({
      acquired: false,
    });

    const run = await jobRunnerService.run(JobName.CLEANUP, () =>
      Promise.resolve(0),
    );
    expect(run.status).toBe(JobRunStatus.SKIPPED);

    const after = await dataSource.getRepository(JobRun).count();
    expect(after - before).toBe(1);
  });

  it('expireSubscriptions: plain expiry marks EXPIRED; a scheduled downgrade is applied for real', async () => {
    const plainExpiryAccountId = await createUser();
    const plainExpirySub = await dataSource.getRepository(Subscription).save(
      dataSource.getRepository(Subscription).create({
        accountId: plainExpiryAccountId,
        planId: proPlan.id,
        billingCycle: BillingCycle.MONTHLY,
        status: SubscriptionStatus.ACTIVE,
        startsAt: new Date(Date.now() - 40 * 24 * 60 * 60 * 1000),
        expiresAt: new Date(Date.now() - 1000),
      }),
    );

    const downgradeAccountId = await createUser();
    const downgradeSub = await dataSource.getRepository(Subscription).save(
      dataSource.getRepository(Subscription).create({
        accountId: downgradeAccountId,
        planId: proPlan.id,
        billingCycle: BillingCycle.MONTHLY,
        status: SubscriptionStatus.ACTIVE,
        startsAt: new Date(Date.now() - 40 * 24 * 60 * 60 * 1000),
        expiresAt: new Date(Date.now() - 1000),
        pendingPlanId: freePlan.id,
        pendingBillingCycle: BillingCycle.MONTHLY,
      }),
    );

    const processed = await expireSubscriptionsJob.execute();
    expect(processed).toBeGreaterThanOrEqual(2);

    const plainAfter = await dataSource
      .getRepository(Subscription)
      .findOneOrFail({ where: { id: plainExpirySub.id } });
    expect(plainAfter.status).toBe(SubscriptionStatus.EXPIRED);
    expect(plainAfter.planId).toBe(proPlan.id); // unchanged — historical record

    const downgradeAfter = await dataSource
      .getRepository(Subscription)
      .findOneOrFail({ where: { id: downgradeSub.id } });
    expect(downgradeAfter.planId).toBe(freePlan.id);
    expect(downgradeAfter.status).toBe(SubscriptionStatus.ACTIVE);
    expect(downgradeAfter.pendingPlanId).toBeNull();
    expect(downgradeAfter.expiresAt.getTime()).toBeGreaterThan(Date.now());
  });

  it('trialEndingReminders: sends exactly one reminder per subscription per threshold, never duplicated on a re-run', async () => {
    const accountId = await createUser();
    const expiresAt = new Date();
    expiresAt.setUTCDate(expiresAt.getUTCDate() + 3);
    expiresAt.setUTCHours(12, 0, 0, 0); // mid-day, safely inside the 3-day window

    const subscription = await dataSource.getRepository(Subscription).save(
      dataSource.getRepository(Subscription).create({
        accountId,
        planId: freePlan.id,
        billingCycle: BillingCycle.MONTHLY,
        status: SubscriptionStatus.TRIAL,
        startsAt: new Date(),
        expiresAt,
      }),
    );

    const firstRun = await trialEndingRemindersJob.execute();
    expect(firstRun).toBeGreaterThanOrEqual(1);

    const secondRun = await trialEndingRemindersJob.execute();
    expect(secondRun).toBe(0); // already sent — no duplicate

    const reminderRows = await dataSource
      .getRepository(TrialReminderSent)
      .count({
        where: { subscriptionId: subscription.id, daysBeforeExpiry: 3 },
      });
    expect(reminderRows).toBe(1);

    const notificationRows = await dataSource
      .getRepository(Notification)
      .count({
        where: { recipientId: accountId, eventType: 'TRIAL_ENDING_REMINDER' },
      });
    expect(notificationRows).toBe(1);
  });

  it('reconcilePendingPayments job completes a late payment via the gateway', async () => {
    const accountId = await createUser();
    const subscription = await dataSource.getRepository(Subscription).save(
      dataSource.getRepository(Subscription).create({
        accountId,
        planId: freePlan.id,
        billingCycle: BillingCycle.MONTHLY,
        status: SubscriptionStatus.ACTIVE,
        startsAt: new Date(),
        expiresAt: new Date(Date.now() + 300 * 24 * 60 * 60 * 1000),
      }),
    );

    const payment = await dataSource.getRepository(Payment).save(
      dataSource.getRepository(Payment).create({
        accountId,
        subscriptionId: subscription.id,
        planId: proPlan.id,
        billingCycle: BillingCycle.MONTHLY,
        gateway: PaymentGateway.ESEWA,
        orderId: `phase7-job-${Date.now()}`,
        amount: 2499,
        currency: 'NPR',
        status: PaymentStatus.PENDING,
      }),
    );

    jest.spyOn(esewaGateway, 'verifyTransaction').mockResolvedValue({
      state: 'completed',
      gatewayTxnId: `ref-phase7-${Date.now()}`,
      raw: { status: 'COMPLETE' },
    });

    const completedCount = await reconcilePendingPaymentsJob.execute();
    expect(completedCount).toBeGreaterThanOrEqual(1);

    const refreshed = await dataSource
      .getRepository(Payment)
      .findOneOrFail({ where: { id: payment.id } });
    expect(refreshed.status).toBe(PaymentStatus.COMPLETED);
  });

  it('admin system endpoints: GET jobs/health work for ANALYST; manual run is SUPER_ADMIN only', async () => {
    const analystToken = await createAdminToken(AdminRoleName.ANALYST);
    const superToken = await createAdminToken(AdminRoleName.SUPER_ADMIN);

    await request(app.getHttpServer())
      .get('/api/admin/v1/system/jobs')
      .set('Authorization', `Bearer ${analystToken}`)
      .expect(200);

    const healthRes = await request(app.getHttpServer())
      .get('/api/admin/v1/system/health')
      .set('Authorization', `Bearer ${analystToken}`)
      .expect(200);
    expect(typeof (healthRes.body as { dbOk: boolean }).dbOk).toBe('boolean');
    expect(
      typeof (healthRes.body as { failedAuditWrites: number })
        .failedAuditWrites,
    ).toBe('number');

    await request(app.getHttpServer())
      .post('/api/admin/v1/system/jobs/billOverdueSweep/run')
      .set('Authorization', `Bearer ${analystToken}`)
      .expect(403);

    const runRes = await request(app.getHttpServer())
      .post('/api/admin/v1/system/jobs/billOverdueSweep/run')
      .set('Authorization', `Bearer ${superToken}`)
      .expect(201);
    expect((runRes.body as { jobName: string }).jobName).toBe(
      'billOverdueSweep',
    );

    await request(app.getHttpServer())
      .post('/api/admin/v1/system/jobs/not-a-real-job/run')
      .set('Authorization', `Bearer ${superToken}`)
      .expect(400);
  });
});
