import { SetMetadata } from '@nestjs/common';

// e.g. @AdminPermission('accounts:suspend') — checked by
// AdminPermissionGuard against the calling admin's role grants. A route
// with no @AdminPermission() is allowed to any authenticated admin (same
// "no metadata = no extra restriction" convention as the tenant
// BusinessRoleGuard).
export const ADMIN_PERMISSION_KEY = 'adminPermission';
export const AdminPermission = (permission: string) =>
  SetMetadata(ADMIN_PERMISSION_KEY, permission);
