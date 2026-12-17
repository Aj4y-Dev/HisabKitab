import { SetMetadata } from '@nestjs/common';

/**
 * Documents, for a non-GET admin route with no @AdminAuditTarget(), WHY
 * it has none — e.g. it creates a row with no id param to key off of
 * before the fact, or it isn't really an entity mutation at all (a job
 * trigger, a notification resend). Required by the route-walking test
 * in admin-audit-target-coverage.e2e-spec.ts: every non-GET admin route
 * not opted out entirely via @AdminNoAudit() must carry either this or
 * @AdminAuditTarget() — never neither, which is how "before is always
 * null" regressed silently in the first place.
 */
export const ADMIN_AUDIT_NO_TARGET_KEY = 'adminAuditNoTarget';
export const AdminAuditNoTarget = (reason: string) =>
  SetMetadata(ADMIN_AUDIT_NO_TARGET_KEY, reason);
