export enum JobName {
  RECONCILE_PENDING_PAYMENTS = 'reconcilePendingPayments',
  EXPIRE_SUBSCRIPTIONS = 'expireSubscriptions',
  TRIAL_ENDING_REMINDERS = 'trialEndingReminders',
  BILL_OVERDUE_SWEEP = 'billOverdueSweep',
  USAGE_SNAPSHOTS = 'usageSnapshots',
  CLEANUP = 'cleanup',
  PURGE_DELETED_ACCOUNTS = 'purgeDeletedAccounts',
  SEND_PURGE_REMINDERS = 'sendPurgeReminders',
}
