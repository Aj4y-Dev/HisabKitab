import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AdminRoute } from 'src/auth/decorators/admin-route.decorator';
import { AdminJwtGuard } from 'src/admin-auth/guards/admin-jwt.guard';
import { AdminPermissionGuard } from 'src/admin-auth/guards/admin-permission.guard';
import { AdminPermission } from 'src/admin-auth/decorators/admin-permission.decorator';
import { AdminAuditService } from './admin-audit.service';
import { AdminAuditQueryDto } from './dto/admin-audit-query.dto';

// Read-only — no update/delete route exists here or anywhere else (see
// AdminAuditLog's own comment: append-only, enforced at the DB-grant
// level too). 'audit:read' is already seeded for SUPPORT, MODERATOR,
// and ANALYST (see scripts/seed-admin-rbac.ts) — SUPER_ADMIN's '*':'*'
// wildcard covers it as well.
@AdminRoute()
@UseGuards(AdminJwtGuard, AdminPermissionGuard)
@ApiTags('Admin Audit')
@Controller('api/admin/v1/audit')
export class AdminAuditController {
  constructor(private readonly adminAuditService: AdminAuditService) {}

  @ApiBearerAuth()
  @AdminPermission('audit:read')
  @ApiOperation({
    summary:
      'Browse the append-only admin audit log — filter by admin, action, target, outcome, and date range',
  })
  @Get()
  findAll(@Query() query: AdminAuditQueryDto) {
    return this.adminAuditService.findAll(query);
  }
}
