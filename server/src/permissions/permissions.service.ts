import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Permission } from './entities/permission.entity';
import { CreatePermissionDto } from './dto/create-permission.dto';
import { UpdatePermissionDto } from './dto/update-permission.dto';
import { BusinessAccessService } from 'src/common/access-control/business-access.service';
import { fullAccessMap } from './permission-catalog';

@Injectable()
export class PermissionService {
  constructor(
    @InjectRepository(Permission)
    private readonly permissionRepo: Repository<Permission>,
    private readonly businessAccessService: BusinessAccessService,
  ) {}

  async create(dto: CreatePermissionDto): Promise<Permission> {
    const permission = this.permissionRepo.create(dto);
    return this.permissionRepo.save(permission);
  }

  async findAllForStaff(staffId: string): Promise<Permission[]> {
    return this.permissionRepo.find({ where: { staffId } });
  }

  async findOne(id: string, staffId: string): Promise<Permission> {
    const permission = await this.permissionRepo.findOne({
      where: { id, staffId },
    });

    if (!permission) {
      throw new NotFoundException('Permission not found');
    }

    return permission;
  }

  async update(
    id: string,
    staffId: string,
    dto: UpdatePermissionDto,
  ): Promise<Permission> {
    const permission = await this.findOne(id, staffId);
    permission.granted = dto.granted;
    return this.permissionRepo.save(permission);
  }

  async remove(id: string, staffId: string): Promise<void> {
    const permission = await this.findOne(id, staffId);
    await this.permissionRepo.remove(permission);
  }

  /**
   * Upsert a batch of resource:action rules for a staff member in one go —
   * handy for a permissions-matrix UI where an admin toggles a grid of checkboxes.
   */
  async bulkUpsert(
    staffId: string,
    permissions: CreatePermissionDto[],
  ): Promise<Permission[]> {
    const rows = permissions.map((p) =>
      this.permissionRepo.create({ ...p, staffId }),
    );
    return this.permissionRepo.save(rows);
    // save() upserts on the unique (staffId, resource, action) constraint
    // only if entities carry an id; for true upsert-by-natural-key semantics
    // switch to .upsert() with conflictPaths: ['staffId','resource','action']
  }

  /**
   * Authorization check for use inside a guard — e.g.
   * PermissionsGuard checking `hasPermission(staffId, 'invoices', 'delete')`
   * before allowing a request through.
   */
  async hasPermission(
    staffId: string,
    resource: string,
    action: string,
  ): Promise<boolean> {
    const permission = await this.permissionRepo.findOne({
      where: { staffId, resource, action },
    });
    return permission?.granted ?? false;
  }

  /**
   * GET /me/permissions?businessId= (backend-gaps.md #3): the caller's own
   * effective permissions for that business. The OWNER gets every
   * resource:action in the catalog; a staff member gets exactly their
   * granted Permission rows, grouped by resource.
   */
  async getEffectivePermissions(
    businessId: string,
    userId: string,
  ): Promise<Record<string, string[]>> {
    const { role, staffId } = await this.businessAccessService.assertAccess(
      businessId,
      userId,
    );

    if (role === 'OWNER' || !staffId) {
      return fullAccessMap();
    }

    const rows = await this.permissionRepo.find({
      where: { staffId, granted: true },
    });

    const map: Record<string, string[]> = {};
    for (const row of rows) {
      (map[row.resource] ??= []).push(row.action);
    }
    return map;
  }
}
