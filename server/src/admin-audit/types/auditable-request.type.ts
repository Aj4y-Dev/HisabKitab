import type { Request } from 'express';

/**
 * A handler/service may set `auditBefore`/`auditAfter` on the request
 * synchronously during its own execution, read once by
 * AdminAuditInterceptor after the handler's Observable resolves.
 * `auditBefore` has no other source (nothing else could know the
 * pre-mutation state); `auditAfter` is optional — when unset, the
 * interceptor falls back to the raw response body, which is correct for
 * any handler that returns a minimal/already-redacted shape but wrong
 * for one that returns a full entity. Mutations that return a full
 * entity (e.g. AdminAccountsService.suspendAccount, to preserve the
 * existing response contract) should set `auditAfter` explicitly to a
 * redacted, field-focused snapshot instead of relying on the fallback.
 */
export type AuditableRequest = Request & {
  auditBefore?: unknown;
  auditAfter?: unknown;
};
