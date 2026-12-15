import { Controller, Get, Param, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiResponse, ApiTags } from '@nestjs/swagger';
import { AuditLogService } from './audit-logs.service';
import { QueryAuditLogDto } from './dto/query-audit-log.dto';
import { AuditLog, WorkspaceType } from './entities/audit-log.entity';
import { BusinessAccessGuard } from 'src/common/access-control/business-access.guard';
import { FamilyAccessGuard } from 'src/common/access-control/family-access.guard';
import { BusinessRoleGuard } from 'src/common/access-control/business-role.guard';
import { RequireBusinessRole } from 'src/common/access-control/business-roles.decorator';
import { ApiPaginatedResponse } from 'src/common/pagination/api-paginated-response.decorator';

// Previously had NO guard at all on either route — any authenticated
// user (a real bug found by tenant-route-guards.e2e-spec.ts: it returned
// 200 for a non-owner and even for a suspended business/family). Both
// guards are applied at the class level; each no-ops when its own
// :businessId/:familyId param is absent, so the business route only
// ever runs the business check and vice versa — same pattern already
// used elsewhere for a controller nested under one param type.
@UseGuards(BusinessAccessGuard, FamilyAccessGuard)
@ApiTags('Audit Logs')
@ApiBearerAuth()
@ApiResponse({ status: 401, description: 'Missing or invalid access token' })
@ApiResponse({
  status: 403,
  description: "Caller doesn't own/manage this workspace",
})
@Controller()
export class AuditLogController {
  constructor(private readonly auditLogService: AuditLogService) {}

  // Logs reveal what other staff did, not just business data — OWNER/
  // ADMIN only, not any staff member who merely has business access.
  // No equivalent role restriction exists for the family route: unlike
  // Staff, FamilyMember has no enforced role enum to restrict against
  // (see FamilyAccessService's own comment), so family audit logs are
  // visible to any confirmed family member for now.
  @UseGuards(BusinessRoleGuard)
  @RequireBusinessRole('OWNER', 'ADMIN')
  @ApiPaginatedResponse(AuditLog)
  @Get('businesses/:businessId/audit-logs')
  findForBusiness(
    @Param('businessId') businessId: string,
    @Query() query: QueryAuditLogDto,
  ) {
    return this.auditLogService.findForWorkspace(
      WorkspaceType.BUSINESS,
      businessId,
      query,
    );
  }

  @ApiPaginatedResponse(AuditLog)
  @Get('families/:familyId/audit-logs')
  findForFamily(
    @Param('familyId') familyId: string,
    @Query() query: QueryAuditLogDto,
  ) {
    return this.auditLogService.findForWorkspace(
      WorkspaceType.FAMILY,
      familyId,
      query,
    );
  }
}
