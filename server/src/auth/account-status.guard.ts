import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { IS_PUBLIC_KEY } from './decorators/public.decorator';
import { IS_ADMIN_ROUTE_KEY } from './decorators/admin-route.decorator';
import { AccountStatusService } from './account-status.service';

/**
 * Registered as a second global APP_GUARD, after JwtAuthGuard (order
 * matters — this reads request.user, which JwtAuthGuard's strategy just
 * populated). Skips the same @Public()/@AdminRoute() routes JwtAuthGuard
 * does, for the same reasons.
 */
@Injectable()
export class AccountStatusGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly accountStatusService: AccountStatusService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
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

    const request = context.switchToHttp().getRequest<Request>();
    const user = request.user;

    // Defensive only — JwtAuthGuard already ran and would have rejected
    // the request before this guard if there were no valid user.
    if (!user?.id) {
      return true;
    }

    await this.accountStatusService.assertActive(user.id, user.sid);
    return true;
  }
}
