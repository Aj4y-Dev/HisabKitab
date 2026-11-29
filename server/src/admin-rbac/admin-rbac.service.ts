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
}
