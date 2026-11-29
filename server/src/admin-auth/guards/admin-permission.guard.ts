import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ADMIN_PERMISSION_KEY } from '../decorators/admin-permission.decorator';
import { AdminRbacService } from 'src/admin-rbac/admin-rbac.service';

/**
 * Runs after AdminJwtGuard. If the route has no
 * @AdminPermission() metadata, any authenticated admin may proceed —
 * same "absence of metadata = no extra restriction" convention used by
 * the tenant BusinessRoleGuard.
 */
@Injectable()
export class AdminPermissionGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly adminRbacService: AdminRbacService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const required = this.reflector.getAllAndOverride<string>(
      ADMIN_PERMISSION_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!required) {
      return true;
    }

    const request = context.switchToHttp().getRequest();
    const adminUser = request.adminUser;

    if (!adminUser) {
      throw new ForbiddenException('Not authenticated');
    }

    const [resource, action] = required.split(':');
    const allowed = await this.adminRbacService.hasPermission(
      adminUser.roleId,
      resource,
      action,
    );

    if (!allowed) {
      throw new ForbiddenException(`Missing admin permission: ${required}`);
    }

    return true;
  }
}
