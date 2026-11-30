import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { JobRun } from './entities/job-run.entity';
import { JobLock } from './entities/job-lock.entity';
import { TrialReminderSent } from './entities/trial-reminder-sent.entity';
import { UsageSnapshot } from './entities/usage-snapshot.entity';
import { PurgeReminderSent } from './entities/purge-reminder-sent.entity';
import { Subscription } from 'src/subscription/entities/subscription.entity';
import { EmalOtp } from 'src/auth/entities/email-otp.entity';
import { User } from 'src/auth/entities/auth.entity';
import { AccountSession } from 'src/auth/entities/account-session.entity';
import { AdminSession } from 'src/admin-auth/entities/admin-session.entity';
import { Business } from 'src/businesses/entities/business.entity';
import { Family } from 'src/families/entities/family.entity';
import { Staff } from 'src/staff/entities/staff.entity';
import { Product } from 'src/product/entities/product.entity';
import { Invoice } from 'src/invoice/entities/invoice.entity';
import { FamilyMember } from 'src/family-members/entities/family-member.entity';
import { AuditLog } from 'src/audit-logs/entities/audit-log.entity';
import { JobLockService } from './job-lock.service';
import { JobRunnerService } from './job-runner.service';
import { JobsRegistryService } from './jobs-registry.service';
import { SchedulerService } from './scheduler.service';
import { ReconcilePendingPaymentsJob } from './reconcile-pending-payments.job';
import { ExpireSubscriptionsJob } from './expire-subscriptions.job';
import { TrialEndingRemindersJob } from './trial-ending-reminders.job';
import { BillOverdueSweepJob } from './bill-overdue-sweep.job';
import { UsageSnapshotsJob } from './usage-snapshots.job';
import { CleanupJob } from './cleanup.job';
import { PurgeDeletedAccountsJob } from './purge-deleted-accounts.job';
import { PaymentsModule } from 'src/payments/payments.module';
import { SubscriptionModule } from 'src/subscription/subscription.module';
import { BillModule } from 'src/bill/bill.module';
import { NotificationsModule } from 'src/notifications/notifications.module';
import { AdminAccountsModule } from 'src/admin-accounts/admin-accounts.module';
import { MailModule } from 'src/common/mail/mail.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      JobRun,
      JobLock,
      TrialReminderSent,
      UsageSnapshot,
      PurgeReminderSent,
      Subscription,
      EmalOtp,
      User,
      AccountSession,
      AdminSession,
      Business,
      Family,
      Staff,
      Product,
      Invoice,
      FamilyMember,
      AuditLog,
    ]),
    PaymentsModule,
    SubscriptionModule,
    BillModule,
    NotificationsModule,
    AdminAccountsModule,
    MailModule,
  ],
  providers: [
    JobLockService,
    JobRunnerService,
    JobsRegistryService,
    SchedulerService,
    ReconcilePendingPaymentsJob,
    ExpireSubscriptionsJob,
    TrialEndingRemindersJob,
    BillOverdueSweepJob,
    UsageSnapshotsJob,
    CleanupJob,
    PurgeDeletedAccountsJob,
  ],
  exports: [JobsRegistryService, JobRunnerService, TypeOrmModule],
})
export class JobsModule {}
