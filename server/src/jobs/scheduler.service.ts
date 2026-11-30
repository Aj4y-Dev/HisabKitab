import { Injectable } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { jobsEnabled } from './jobs-enabled.util';
import { JobsRegistryService } from './jobs-registry.service';
import { JobName } from './job-names';

const ASIA_KATHMANDU = 'Asia/Kathmandu';

/**
 * Every cron expression lives here, in one place — each job's own
 * class stays purely about its business logic (execute()), directly
 * callable from tests without the scheduler. jobsEnabled() gates every
 * handler so NODE_ENV=test (JOBS_ENABLED unset) never fires these in
 * the background during an e2e run — see jobs-enabled.util.ts.
 *
 * User-facing daily jobs (the ones that result in an email/notification
 * reaching a real person) run at 9:00 AM Nepal time — a reasonable
 * local-morning hour, not the middle of the night UTC happens to land
 * on. Maintenance jobs (no user ever sees these directly) run
 * 2:00-3:00 AM Nepal time, staggered 15 minutes apart so they don't all
 * contend for DB connections at once. billOverdueSweep and the 15-min/
 * hourly jobs are left on their original UTC-relative schedule — time
 * of day doesn't matter for those.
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

  @Cron('20 0 * * *')
  async handleBillOverdueSweep(): Promise<void> {
    if (!jobsEnabled()) return;
    await this.jobsRegistry.runByName(JobName.BILL_OVERDUE_SWEEP);
  }

  // --- User-facing, 9:00 AM Nepal time ---

  @Cron('0 9 * * *', { timeZone: ASIA_KATHMANDU })
  async handleTrialEndingReminders(): Promise<void> {
    if (!jobsEnabled()) return;
    await this.jobsRegistry.runByName(JobName.TRIAL_ENDING_REMINDERS);
  }

  @Cron('5 9 * * *', { timeZone: ASIA_KATHMANDU })
  async handleSendPurgeReminders(): Promise<void> {
    if (!jobsEnabled()) return;
    await this.jobsRegistry.runByName(JobName.SEND_PURGE_REMINDERS);
  }

  // --- Maintenance, 2:00-3:00 AM Nepal time ---

  @Cron('0 2 * * *', { timeZone: ASIA_KATHMANDU })
  async handleCleanup(): Promise<void> {
    if (!jobsEnabled()) return;
    await this.jobsRegistry.runByName(JobName.CLEANUP);
  }

  @Cron('15 2 * * *', { timeZone: ASIA_KATHMANDU })
  async handleUsageSnapshots(): Promise<void> {
    if (!jobsEnabled()) return;
    await this.jobsRegistry.runByName(JobName.USAGE_SNAPSHOTS);
  }

  // Never dry-run — only the manual admin endpoint can pass dryRun:true
  // (runByName's default here is false either way).
  @Cron('30 2 * * *', { timeZone: ASIA_KATHMANDU })
  async handlePurgeDeletedAccounts(): Promise<void> {
    if (!jobsEnabled()) return;
    await this.jobsRegistry.runByName(JobName.PURGE_DELETED_ACCOUNTS);
  }
}
