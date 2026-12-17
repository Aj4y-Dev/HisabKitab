import { SetMetadata } from '@nestjs/common';
import type { EntityTarget, ObjectLiteral } from 'typeorm';

export interface AdminAuditTargetOptions {
  /**
   * The TypeORM entity AdminAuditInterceptor loads (by primary key,
   * then redacts) before the handler runs and again after it succeeds
   * — automatic before/after capture for any admin mutation, with no
   * per-service snapshot code required. If the handler/service already
   * set `req.auditBefore`/`req.auditAfter` itself (e.g.
   * AdminAccountsService, which needs a computed `status` field the
   * raw row doesn't have), that explicit value wins — this is a
   * fallback, not an override.
   */
  entity: EntityTarget<ObjectLiteral>;
  /** Route param holding the entity's id. Defaults to 'id'. */
  idParam?: string;
  /** admin_audit_logs.targetType override. Defaults to the entity class's name. */
  targetType?: string;
}

// Can be applied at the controller level (every route shares one entity
// — e.g. AdminAccountsController, always User) or per-method (a
// controller whose routes target different entities by the same :id
// param name — e.g. AdminWorkspacesController's business vs family
// routes).
export const ADMIN_AUDIT_TARGET_KEY = 'adminAuditTarget';
export const AdminAuditTarget = (options: AdminAuditTargetOptions) =>
  SetMetadata(ADMIN_AUDIT_TARGET_KEY, options);
