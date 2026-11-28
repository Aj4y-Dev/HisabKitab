import { Controller, Get, Param, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiResponse, ApiTags } from '@nestjs/swagger';
import { AuditLogService } from './audit-logs.service';
import { QueryAuditLogDto } from './dto/query-audit-log.dto';
import { WorkspaceType } from './entities/audit-log.entity';

@ApiTags('Audit Logs')
@ApiBearerAuth()
@ApiResponse({ status: 401, description: 'Missing or invalid access token' })
@Controller()
export class AuditLogController {
  constructor(private readonly auditLogService: AuditLogService) {}

  // NOTE: should be restricted to owner/admin-role staff specifically,
  // not any authenticated member of the business — logs reveal what
  // other staff did, not just business data.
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
