/**
 * Well-known sentinel used as `suspendedBy` when the SYSTEM (not a
 * platform admin) suspends a workspace — currently only when an
 * account is soft-deleted, suspending its owned businesses/families
 * (see AdminAccountsService.softDelete). suspendedBy columns are typed
 * uuid with no FK constraint (informational only — see Family's own
 * comment on that column), so a reserved all-zero UUID is used rather
 * than widening the column to a free-text value. Restore checks for
 * this exact value (paired with SYSTEM_SUSPENSION_REASON) to reactivate
 * only workspaces suspended for this specific reason — never one an
 * admin suspended separately for an unrelated reason.
 */
export const SYSTEM_ACTOR_ID = '00000000-0000-0000-0000-000000000000';

export const SYSTEM_SUSPENSION_REASON_ACCOUNT_DELETED = 'ACCOUNT_DELETED';
