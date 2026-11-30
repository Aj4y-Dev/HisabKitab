/**
 * Every outbound call to eSewa/Khalti must bound how long it can hold
 * things up — in particular, PaymentsService.verifyAndTransition makes
 * this call BEFORE opening any DB transaction specifically so a slow or
 * hanging gateway never holds a Postgres row lock. A bounded timeout
 * here is the other half of that guarantee: without it, a gateway that
 * never responds would hang the calling request/job indefinitely even
 * though no lock is held.
 */
export const GATEWAY_HTTP_TIMEOUT_MS = 10_000;
