import { BadRequestException, Injectable } from '@nestjs/common';
import { JobRunnerService, JobOutcome } from './job-runner.service';
import { JobRun } from './entities/job-run.entity';
import { JobName } from './job-names';
import { ReconcilePendingPaymentsJob } from './reconcile-pending-payments.job';
import { ExpireSubscriptionsJob } from './expire-subscriptions.job';
import { TrialEndingRemindersJob } from './trial-ending-reminders.job';
import { BillOverdueSweepJob } from './bill-overdue-sweep.job';
import { UsageSnapshotsJob } from './usage-snapshots.job';
import { CleanupJob } from './cleanup.job';
import { PurgeDeletedAccountsJob } from './purge-deleted-accounts.job';

type JobFn = (
  renew: () => Promise<void>,
  dryRun?: boolean,
) => Promise<number | void | JobOutcome>;

/**
 * The one place that knows every job's name and how to actually run
 * it — both SchedulerService's @Cron handlers and the manual
 * POST /api/admin/v1/system/jobs/:name/run endpoint call runByName,
 * never a job's execute() directly, so a manual run gets the exact
 * same lease-lock + job_runs bookkeeping a scheduled one does.
 *
 * `dryRun` is only meaningful for purgeDeletedAccounts (every other
 * job ignores it) — the scheduled @Cron trigger never passes it, so a
 * scheduled run is never a dry run, only a manual one can be.
 */
@Injectable()
export class JobsRegistryService {
  private readonly jobs: Record<JobName, JobFn>;

  constructor(
    private readonly jobRunnerService: JobRunnerService,
    reconcilePendingPaymentsJob: ReconcilePendingPaymentsJob,
    expireSubscriptionsJob: ExpireSubscriptionsJob,
    trialEndingRemindersJob: TrialEndingRemindersJob,
    billOverdueSweepJob: BillOverdueSweepJob,
    usageSnapshotsJob: UsageSnapshotsJob,
    cleanupJob: CleanupJob,
    purgeDeletedAccountsJob: PurgeDeletedAccountsJob,
  ) {
    this.jobs = {
      [JobName.RECONCILE_PENDING_PAYMENTS]: (renew) =>
        reconcilePendingPaymentsJob.execute(renew),
      [JobName.EXPIRE_SUBSCRIPTIONS]: () => expireSubscriptionsJob.execute(),
      [JobName.TRIAL_ENDING_REMINDERS]: () => trialEndingRemindersJob.execute(),
      [JobName.BILL_OVERDUE_SWEEP]: () => billOverdueSweepJob.execute(),
      [JobName.USAGE_SNAPSHOTS]: () => usageSnapshotsJob.execute(),
      [JobName.CLEANUP]: () => cleanupJob.execute(),
      [JobName.PURGE_DELETED_ACCOUNTS]: (renew, dryRun) =>
        purgeDeletedAccountsJob.execute(dryRun ?? false, renew),
      [JobName.SEND_PURGE_REMINDERS]: () =>
        purgeDeletedAccountsJob.executeReminders(),
    };
  }

  listJobNames(): JobName[] {
    return Object.values(JobName);
  }

  async runByName(
    name: JobName,
    triggeredBy: 'schedule' | 'manual' = 'schedule',
    dryRun = false,
  ): Promise<JobRun> {
    const fn = this.jobs[name];
    if (!fn) {
      throw new BadRequestException(`Unknown job: ${name}`);
    }
    return this.jobRunnerService.run(
      name,
      (renew) => fn(renew, dryRun),
      triggeredBy,
    );
  }
}
