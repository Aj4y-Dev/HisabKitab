import { Injectable } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { jobsEnabled } from './jobs-enabled.util';
import { JobsRegistryService } from './jobs-registry.service';
import { JobName } from './job-names';

/**
 * Every cron expression lives here, in one place — each job's own
 * class stays purely about its business logic (execute()), directly
 * callable from tests without the scheduler. jobsEnabled() gates every
 * handler so NODE_ENV=test (JOBS_ENABLED unset) never fires these in
 * the background during an e2e run — see jobs-enabled.util.ts.
 *
 * Daily jobs are staggered (00:10, 00:20, 00:30, 00:40) so they don't
 * all contend for DB connections at exactly midnight.
 */
@Injectable()
export class SchedulerService {
  constructor(private readonly jobsRegistry: JobsRegistryService) {}

  @Cron('*/15 * * * *')
  async handleReconcilePendingPayments(): Promise<void> {
    if (!jobsEnabled()) return;
    await this.jobsRegistry.runByName(JobName.RECONCILE_PENDING_PAYMENTS);
  }

  @Cron('0 * * * *')
  async handleExpireSubscriptions(): Promise<void> {
    if (!jobsEnabled()) return;
    await this.jobsRegistry.runByName(JobName.EXPIRE_SUBSCRIPTIONS);
  }

  @Cron('10 0 * * *')
  async handleTrialEndingReminders(): Promise<void> {
    if (!jobsEnabled()) return;
    await this.jobsRegistry.runByName(JobName.TRIAL_ENDING_REMINDERS);
  }

  @Cron('20 0 * * *')
  async handleBillOverdueSweep(): Promise<void> {
    if (!jobsEnabled()) return;
    await this.jobsRegistry.runByName(JobName.BILL_OVERDUE_SWEEP);
  }

  @Cron('30 0 * * *')
  async handleUsageSnapshots(): Promise<void> {
    if (!jobsEnabled()) return;
    await this.jobsRegistry.runByName(JobName.USAGE_SNAPSHOTS);
  }

  @Cron('40 0 * * *')
  async handleCleanup(): Promise<void> {
    if (!jobsEnabled()) return;
    await this.jobsRegistry.runByName(JobName.CLEANUP);
  }

  // Never dry-run — only the manual admin endpoint can pass dryRun:true
  // (runByName's default here is false either way).
  @Cron('50 0 * * *')
  async handlePurgeDeletedAccounts(): Promise<void> {
    if (!jobsEnabled()) return;
    await this.jobsRegistry.runByName(JobName.PURGE_DELETED_ACCOUNTS);
  }
}
