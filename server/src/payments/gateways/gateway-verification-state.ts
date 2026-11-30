/**
 * 'completed' and 'failed' are terminal; 'pending' means the gateway
 * itself hasn't resolved the transaction yet (e.g. eSewa's PENDING,
 * Khalti's Pending/Initiated) — PaymentsService.verifyAndTransition
 * leaves a 'pending' payment's status untouched so a later callback or
 * the reconcile job can check it again, rather than terminally marking
 * it FAILED after a single inconclusive check.
 */
export type GatewayVerificationState = 'completed' | 'pending' | 'failed';
