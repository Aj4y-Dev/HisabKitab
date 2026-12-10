import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { PermissionService } from './permissions.service';
import {
  REQUIRES_PERMISSION_KEY,
  RequiredPermission,
} from './requires-permission.decorator';

/**
 * Run AFTER BusinessAccessGuard/StaffAccessGuard (order matters in
 * @UseGuards(...) — class-level guards run before method-level ones,
 * which is where this is applied) — those guards already confirmed the
 * caller has *some* relationship to the business and stashed
 * request.businessRole + request.staffId.
 *
 * The business OWNER always passes (full access to everything they own).
 * A staff member needs a granted Permission row for this exact
 * (resource, action) pair — a missing row is denied, same fail-closed
 * convention as EntitlementService.assertHasFeature for plan features.
 * A route with no @RequiresPermission metadata is unrestricted (any
 * owner/active-staff member who already passed the business-access guard).
 */
@Injectable()
export class PermissionGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly permissionService: PermissionService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const required = this.reflector.getAllAndOverride<RequiredPermission>(
      REQUIRES_PERMISSION_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!required) {
      return true;
    }

    const request = context.switchToHttp().getRequest<Request>();

    if (request.businessRole === 'OWNER') {
      return true;
    }

    if (!request.staffId) {
      // Guard misconfiguration (BusinessAccessGuard/StaffAccessGuard didn't
      // run first) rather than a legitimate caller — fail closed either way.
      throw new ForbiddenException(
        `Missing permission: ${required.resource}:${required.action}`,
      );
    }

    const allowed = await this.permissionService.hasPermission(
      request.staffId,
      required.resource,
      required.action,
    );

    if (!allowed) {
      throw new ForbiddenException(
        `Missing permission: ${required.resource}:${required.action}`,
      );
    }

    return true;
  }
}
