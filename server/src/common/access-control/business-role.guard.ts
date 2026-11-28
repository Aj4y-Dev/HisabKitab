import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { REQUIRE_BUSINESS_ROLE } from './business-roles.decorator';

/**
 * Run AFTER BusinessAccessGuard (order matters in @UseGuards(...)) — reads
 * the request.businessRole it set and rejects if the route declared
 * @RequireBusinessRole(...) and the caller's role isn't in that list.
 * A route with no @RequireBusinessRole metadata is unrestricted (any
 * owner/active-staff member who already passed BusinessAccessGuard).
 */
@Injectable()
export class BusinessRoleGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<string[]>(
      REQUIRE_BUSINESS_ROLE,
      [context.getHandler(), context.getClass()],
    );

    if (!requiredRoles || requiredRoles.length === 0) {
      return true;
    }

    const request = context.switchToHttp().getRequest<Request>();
    const role = request.businessRole?.toUpperCase();

    if (!role || !requiredRoles.includes(role)) {
      throw new ForbiddenException(
        `Requires one of these business roles: ${requiredRoles.join(', ')}`,
      );
    }

    return true;
  }
}
