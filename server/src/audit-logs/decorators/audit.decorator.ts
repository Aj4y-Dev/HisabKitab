import { SetMetadata } from '@nestjs/common';
import { WorkspaceType, AuditAction } from '../entities/audit-log.entity';

export const AUDIT_METADATA_KEY = 'audit_metadata';

export interface AuditOptions {
  action: AuditAction | string;
  entityType: string;
  workspaceType: WorkspaceType;
  /** Route param name holding the workspace id, e.g. 'businessId' or 'familyId' */
  workspaceParam: string;
  /** Route param name holding the entity id, e.g. 'id' — omit for CREATE routes where the id comes from the response instead */
  entityIdParam?: string;
}

/**
 * Apply to any controller method to have AuditInterceptor log it
 * automatically. Example:
 *
 *   @Audit({
 *     action: AuditAction.DELETE,
 *     entityType: 'Product',
 *     workspaceType: WorkspaceType.BUSINESS,
 *     workspaceParam: 'businessId',
 *     entityIdParam: 'id',
 *   })
 *   @Delete(':id')
 *   remove(...) { ... }
 */
export const Audit = (options: AuditOptions) =>
  SetMetadata(AUDIT_METADATA_KEY, options);
