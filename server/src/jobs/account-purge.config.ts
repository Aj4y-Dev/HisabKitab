/** Days after soft-delete before an account is eligible for permanent purge. */
export function getAccountPurgeDays(): number {
  const raw = process.env.ACCOUNT_PURGE_DAYS;
  const parsed = raw ? Number.parseInt(raw, 10) : NaN;
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 30;
}

/** Days before the purge date that the one warning reminder goes out. */
export const PURGE_REMINDER_DAYS_BEFORE = 7;
