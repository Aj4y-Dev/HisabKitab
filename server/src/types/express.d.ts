import type { AuthUser } from '../auth/types/auth-user.type';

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
    }
  }
}

export {};
