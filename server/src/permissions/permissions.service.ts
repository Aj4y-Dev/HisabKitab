import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Permission } from './entities/permission.entity';
import { CreatePermissionDto } from './dto/create-permission.dto';
import { UpdatePermissionDto } from './dto/update-permission.dto';
import { PermissionGrantDto } from './dto/replace-permissions.dto';
import { BusinessAccessService } from 'src/common/access-control/business-access.service';
import {
  allCatalogPairs,
  fullAccessMap,
  isKnownPermission,
} from './permission-catalog';
import { findRolePreset } from './role-presets';
import { Staff } from 'src/staff/entities/staff.entity';
import { AuditLogService } from 'src/audit-logs/audit-logs.service';
import {
  AuditAction,
  WorkspaceType,
} from 'src/audit-logs/entities/audit-log.entity';
import type { RequestMeta } from 'src/common/utils/request-meta.util';

@Injectable()
export class PermissionService {
  constructor(
    @InjectRepository(Permission)
    private readonly permissionRepo: Repository<Permission>,
    @InjectRepository(Staff)
    private readonly staffRepo: Repository<Staff>,
    private readonly businessAccessService: BusinessAccessService,
    private readonly auditLogService: AuditLogService,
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

  private async findStaffOrFail(staffId: string): Promise<Staff> {
    const staff = await this.staffRepo.findOne({ where: { id: staffId } });
    if (!staff) {
      throw new NotFoundException('Staff member not found');
    }
    return staff;
  }

  /** `{resource}:{action}` per true row, sorted — a deterministic, readable audit snapshot. */
  private snapshotGranted(rows: Permission[]): Record<string, unknown> {
    return {
      granted: rows
        .filter((r) => r.granted)
        .map((r) => `${r.resource}:${r.action}`)
        .sort(),
    };
  }

  /**
   * Shared by replaceAll/resetToRoleDefaults: writes exactly one row per
   * catalog resource:action pair (never a partial set — any pair not in
   * `grants` ends up granted:false), replacing whatever was there
   * before, and audits the before/after diff.
   */
  private async applyFullGrantSet(
    staff: Staff,
    grants: Map<string, boolean>,
    actorId: string,
    meta: RequestMeta,
  ): Promise<Permission[]> {
    const before = await this.permissionRepo.find({
      where: { staffId: staff.id },
    });

    await this.permissionRepo.delete({ staffId: staff.id });

    const rows = allCatalogPairs().map(({ resource, action }) =>
      this.permissionRepo.create({
        staffId: staff.id,
        resource,
        action,
        granted: grants.get(`${resource}:${action}`) ?? false,
      }),
    );
    const saved = await this.permissionRepo.save(rows);

    await this.auditLogService.log({
      workspaceType: WorkspaceType.BUSINESS,
      workspaceId: staff.businessId,
      actorId,
      action: AuditAction.PERMISSION_CHANGE,
      entityType: 'Staff',
      entityId: staff.id,
      ipAddress: meta.ipAddress,
      deviceInfo: meta.deviceInfo,
      before: this.snapshotGranted(before),
      after: this.snapshotGranted(saved),
    });

    return saved;
  }

  /**
   * backend-gaps.md #25: PUT staff/:staffId/permissions — the full grant
   * list for this staff member, validated against PERMISSION_CATALOG.
   * OWNER-only (enforced by PermissionController's class-level guards,
   * same as every other route on this controller — see that
   * controller's own comment on why staff can never reach this, not
   * even via a "staff:manage" grant: editing permissions is exactly the
   * privilege-escalation path those guards exist to close).
   */
  async replaceAll(
    staffId: string,
    permissions: PermissionGrantDto[],
    actorId: string,
    meta: RequestMeta,
  ): Promise<Permission[]> {
    const staff = await this.findStaffOrFail(staffId);

    const unknown = permissions.filter(
      (p) => !isKnownPermission(p.resource, p.action),
    );
    if (unknown.length > 0) {
      throw new BadRequestException(
        `Unknown permission(s): ${unknown.map((p) => `${p.resource}:${p.action}`).join(', ')}`,
      );
    }

    const grants = new Map(
      permissions.map((p) => [`${p.resource}:${p.action}`, p.granted]),
    );
    return this.applyFullGrantSet(staff, grants, actorId, meta);
  }

  /**
   * backend-gaps.md #25: POST staff/:staffId/permissions/reset-to-role-
   * defaults — replaces the staff member's whole grant set with the
   * preset for their current `role` string (role-presets.ts). 400 if
   * the role doesn't match any known preset — resetting to "nothing
   * defined" would silently revoke everything, which is worse than
   * telling the caller there's no default to reset to.
   */
  async resetToRoleDefaults(
    staffId: string,
    actorId: string,
    meta: RequestMeta,
  ): Promise<Permission[]> {
    const staff = await this.findStaffOrFail(staffId);
    const preset = findRolePreset(staff.role);
    if (!preset) {
      throw new BadRequestException(
        staff.role
          ? `No default permission set for role "${staff.role}"`
          : 'This staff member has no role set, so there is no default permission set to reset to',
      );
    }

    const grants = new Map<string, boolean>();
    for (const [resource, actions] of Object.entries(preset)) {
      for (const action of actions) {
        grants.set(`${resource}:${action}`, true);
      }
    }
    return this.applyFullGrantSet(staff, grants, actorId, meta);
  }
}
