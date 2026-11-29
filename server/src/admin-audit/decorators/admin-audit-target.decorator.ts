import { SetMetadata } from '@nestjs/common';

// Optional — names the entity type a route's audit rows should record as
// targetType (e.g. 'Account'). Falls back to the controller class name
// if omitted. targetId always comes from the route's :id param when
// present, else the response body's `id` field.
export const ADMIN_AUDIT_TARGET_KEY = 'adminAuditTarget';
export const AdminAuditTarget = (targetType: string) =>
  SetMetadata(ADMIN_AUDIT_TARGET_KEY, targetType);
