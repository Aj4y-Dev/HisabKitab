import { SetMetadata } from '@nestjs/common';
import { isKnownPermission } from './permission-catalog';

export const REQUIRES_PERMISSION_KEY = 'requiresPermission';

export interface RequiredPermission {
  resource: string;
  action: string;
}

/**
 * Pair with @UseGuards(PermissionGuard) on a route nested under
 * businesses/:businessId/... (requires BusinessAccessGuard to have already
 * run and set request.businessRole/request.staffId). The business OWNER
 * always passes; a staff member needs a granted Permission row for this
 * exact (resource, action) pair — see PermissionGuard.
 */
export const RequiresPermission = (resource: string, action: string) => {
  if (!isKnownPermission(resource, action)) {
    // Fails at module-load time (decorators run when the class is defined,
    // i.e. at import), not per-request — a typo'd resource/action can't
    // silently ship as an unenforceable route.
    throw new Error(
      `@RequiresPermission('${resource}', '${action}') doesn't match any entry in PERMISSION_CATALOG (src/permissions/permission-catalog.ts)`,
    );
  }
  return SetMetadata(REQUIRES_PERMISSION_KEY, { resource, action });
};
