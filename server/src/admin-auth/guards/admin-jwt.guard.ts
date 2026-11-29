import { ExecutionContext, Injectable } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import type { IAuthModuleOptions } from '@nestjs/passport';

// Applied explicitly per-controller/route under /api/admin/v1 — NOT a
// global APP_GUARD (that's the tenant JwtAuthGuard's job). Admin routes
// opt in to this; nothing else in the app ever runs it.
//
// Overriding getAuthenticateOptions to set `property: 'adminUser'` makes
// passport attach the validated admin to request.adminUser instead of
// the default request.user — keeps it completely distinct from the
// tenant AuthUser shape (see types/express.d.ts), so there's no
// ambiguity about which identity a handler is looking at, and no risk of
// one overwriting the other if a request somehow ran both guards.
@Injectable()
export class AdminJwtGuard extends AuthGuard('admin-jwt-access') {
  getAuthenticateOptions(_context: ExecutionContext): IAuthModuleOptions {
    return { property: 'adminUser' };
  }
}
