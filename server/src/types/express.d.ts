import type { AuthUser } from '../auth/types/auth-user.type';
import type { AdminUser } from '../admin-auth/types/admin-user.type';

declare global {
  namespace Express {
    // Passport types `Request.user` as `Express.User | undefined` and
    // leaves `User` an empty interface for apps to extend — this is that
    // extension point, rather than re-declaring `Request.user` directly
    // (which would conflict with passport's own declaration).
    // eslint-disable-next-line @typescript-eslint/no-empty-object-type
    interface User extends AuthUser {}

    interface Request {
      // Set by BusinessAccessGuard once the caller's relationship to
      // :businessId is confirmed — 'OWNER' or the staff member's role.
      businessRole?: string;

      // Set by FamilyAccessGuard/GoalAccessGuard once the caller's
      // relationship to :familyId (or the goal's family) is confirmed —
      // 'OWNER' or the family member's role (which may be null — see
      // FamilyAccessService).
      familyRole?: string | null;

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
