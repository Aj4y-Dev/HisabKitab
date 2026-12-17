import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AdminRolePermission } from './entities/admin-role-permission.entity';

@Injectable()
export class AdminRbacService {
  constructor(
    @InjectRepository(AdminRolePermission)
    private readonly permissionRepo: Repository<AdminRolePermission>,
  ) {}

  /**
   * True if the role has an exact (resource, action) grant, or a
   * wildcard covering it ('*' on either/both columns — SUPER_ADMIN is
   * seeded with resource='*', action='*').
   */
  async hasPermission(
    roleId: string,
    resource: string,
    action: string,
  ): Promise<boolean> {
    const grants = await this.permissionRepo.find({ where: { roleId } });
    return grants.some(
      (g) =>
        (g.resource === resource || g.resource === '*') &&
        (g.action === action || g.action === '*'),
    );
  }

  async getPermissionsForRole(roleId: string): Promise<AdminRolePermission[]> {
    return this.permissionRepo.find({ where: { roleId } });
  }

  /**
   * The same (resource, action) grants hasPermission() checks against,
   * flattened to the "resource:action" string form every
   * @AdminPermission() decorator already uses — so a role with the
   * SUPER_ADMIN wildcard grant reports as a single "*:*" entry rather
   * than being expanded against every permission that currently exists
   * (which would go stale the moment a new one is added). Consumed by
   * GET /admin/v1/auth/me so the client can gate its own UI on a real
   * permissions list instead of hand-maintaining a mirror of
   * seed-admin-rbac.ts's matrix.
   */
  async getEffectivePermissions(roleId: string): Promise<string[]> {
    const grants = await this.getPermissionsForRole(roleId);
    return grants.map((g) => `${g.resource}:${g.action}`);
  }
}
