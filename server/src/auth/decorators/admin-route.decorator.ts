import { SetMetadata } from '@nestjs/common';

// Marks a route (or controller) as belonging to the admin API. The tenant
// global JwtAuthGuard skips these entirely — it neither authenticates nor
// blocks them — so the admin module's own guards (AdminJwtGuard /
// AdminMfaPendingGuard / AdminPermissionGuard) are the only thing
// standing in front of them. Every controller under /api/admin/v1 must
// carry this — it also drives AdminAuditInterceptor, which is applied
// globally but only actually logs requests carrying this metadata.
export const IS_ADMIN_ROUTE_KEY = 'isAdminRoute';
export const AdminRoute = () => SetMetadata(IS_ADMIN_ROUTE_KEY, true);
