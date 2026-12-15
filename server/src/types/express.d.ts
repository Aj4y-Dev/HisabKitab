import type { AuthUser } from '../auth/types/auth-user.type';
import type { AdminUser } from '../admin-auth/types/admin-user.type';
import type { FamilyViewer } from '../common/access-control/family-access.service';
import type { PrivacyMode } from '../families/entities/family.entity';

declare global {
  namespace Express {
    // Passport types `Request.user` as `Express.User | undefined` and
    // leaves `User` an empty interface for apps to extend — this is that
    // extension point, rather than re-declaring `Request.user` directly
    // (which would conflict with passport's own declaration).
    // eslint-disable-next-line @typescript-eslint/no-empty-object-type
    interface User extends AuthUser {}

    interface Request {
      // Set by BusinessAccessGuard/StaffAccessGuard once the caller's
      // relationship to the business is confirmed — 'OWNER' or the staff
      // member's role.
      businessRole?: string;

      // Set alongside businessRole — null for the OWNER, the Staff row id
      // for a staff member. PermissionGuard uses this to look up granted
      // Permission rows (see src/permissions).
      staffId?: string | null;

      // Set by FamilyAccessGuard/GoalAccessGuard once the caller's
      // relationship to :familyId (or the goal's family) is confirmed —
      // 'OWNER' or the family member's role (which may be null — see
      // FamilyAccessService).
      familyRole?: string | null;

      // Set alongside familyRole by the same guard — the typed Viewer
      // (backend-gaps.md #28) and the family's own privacyMode, both
      // resolved from ONE DB round trip so FamilyPrivacyInterceptor and
      // any controller/service needing viewer-aware behavior (e.g. a
      // summary/aggregate endpoint) never has to re-query for them.
      familyViewer?: FamilyViewer;
      familyPrivacyMode?: PrivacyMode;

      // Set by AdminJwtGuard (property: 'adminUser') — deliberately a
      // separate property from `user`, never populated on a tenant
      // request and vice versa.
      adminUser?: AdminUser;

      // Set by AdminRefreshGuard (property: 'adminRefreshUser') during
      // the admin refresh-token flow only.
      adminRefreshUser?: { id: string; refreshToken: string };
    }
  }
}

export {};
