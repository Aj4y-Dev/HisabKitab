import { JobName } from './job-names';

const DEFAULT_LEASE_MS = 10 * 60 * 1000;
const LONG_LEASE_MS = 30 * 60 * 1000;

/**
 * Each lease must outlast the job's own worst-case runtime — reconcile
 * (re-verifies every pending/expired payment against a gateway, one
 * HTTP round trip each) and purge (up to 50 accounts, each its own
 * transaction) are the two jobs sized to actually need the longer
 * lease; both also renew it between batch items (see JobLockService's
 * `renew` callback) rather than relying on one upfront lease alone.
 */
const JOB_LEASE_MS: Record<JobName, number> = {
  [JobName.RECONCILE_PENDING_PAYMENTS]: LONG_LEASE_MS,
  [JobName.EXPIRE_SUBSCRIPTIONS]: DEFAULT_LEASE_MS,
  [JobName.TRIAL_ENDING_REMINDERS]: DEFAULT_LEASE_MS,
  [JobName.BILL_OVERDUE_SWEEP]: DEFAULT_LEASE_MS,
  [JobName.USAGE_SNAPSHOTS]: DEFAULT_LEASE_MS,
  [JobName.CLEANUP]: DEFAULT_LEASE_MS,
  [JobName.PURGE_DELETED_ACCOUNTS]: LONG_LEASE_MS,
  [JobName.SEND_PURGE_REMINDERS]: DEFAULT_LEASE_MS,
};

export function getJobLeaseMs(jobName: JobName): number {
  return JOB_LEASE_MS[jobName] ?? DEFAULT_LEASE_MS;
}
