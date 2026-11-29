import { ExecutionContext, Injectable } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { Reflector } from '@nestjs/core';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import { IS_ADMIN_ROUTE_KEY } from '../decorators/admin-route.decorator';

/**
 * Registered as the global APP_GUARD (see AuthModule) — every route in the
 * app requires a valid access token unless it (or its controller) is
 * decorated with @Public(). This replaces the old pattern of each
 * controller opting in to @UseGuards(AccessTokenGuard) individually, which
 * was applied so inconsistently that most routes had no auth at all.
 *
 * Routes marked @AdminRoute() are skipped entirely here — not treated as
 * public, just not this guard's concern. The admin module's own
 * AdminJwtGuard/AdminMfaPendingGuard/AdminPermissionGuard are the only
 * auth in front of those, applied at the admin controller level. This
 * keeps the
 * two identity systems fully separate: a tenant access token never
 * reaches an admin route handler (admin routes never run this guard's
 * strategy at all), and — the other direction — this guard's
 * 'jwt-access' strategy explicitly rejects tokens whose audience isn't
 * the tenant one (see AccessTokenStrategy), so an admin token presented
 * on a tenant route fails even though it's a validly-signed JWT.
 */
@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt-access') {
  constructor(private readonly reflector: Reflector) {
    super();
  }

  canActivate(context: ExecutionContext) {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (isPublic) {
      return true;
    }

    const isAdminRoute = this.reflector.getAllAndOverride<boolean>(
      IS_ADMIN_ROUTE_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (isAdminRoute) {
      return true;
    }

    return super.canActivate(context);
  }
}
