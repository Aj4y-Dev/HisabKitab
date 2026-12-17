import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { AdminRoute } from 'src/auth/decorators/admin-route.decorator';
import { AdminJwtGuard } from 'src/admin-auth/guards/admin-jwt.guard';
import { AdminPermissionGuard } from 'src/admin-auth/guards/admin-permission.guard';
import { AdminPermission } from 'src/admin-auth/decorators/admin-permission.decorator';
import { CurrentAdmin } from 'src/admin-auth/decorators/current-admin.decorator';
import type { AdminUser } from 'src/admin-auth/types/admin-user.type';
import { AdminAuditTarget } from 'src/admin-audit/decorators/admin-audit-target.decorator';
import { Business } from 'src/businesses/entities/business.entity';
import { Family } from 'src/families/entities/family.entity';
import { AdminWorkspacesService } from './admin-workspaces.service';
import { SuspendWorkspaceDto } from './dto/suspend-workspace.dto';
import { AdminWorkspaceQueryDto } from './dto/admin-workspace-query.dto';

// Permission resource is 'workspaces' — already seeded for MODERATOR
// (workspaces:suspend/reactivate) in scripts/seed-admin-rbac.ts;
// SUPER_ADMIN's '*':'*' wildcard covers it too. No other role can hit
// these.
@AdminRoute()
@UseGuards(AdminJwtGuard, AdminPermissionGuard)
@ApiTags('Admin Workspaces')
@Controller('api/admin/v1/workspaces')
export class AdminWorkspacesController {
  constructor(
    private readonly adminWorkspacesService: AdminWorkspacesService,
  ) {}

  @ApiBearerAuth()
  @AdminPermission('workspaces:list')
  @ApiOperation({
    summary:
      'List businesses — owner, plan, status, counts of staff/products/invoices',
  })
  @Get('businesses')
  listBusinesses(@Query() query: AdminWorkspaceQueryDto) {
    return this.adminWorkspacesService.listBusinesses(query);
  }

  @ApiBearerAuth()
  @AdminPermission('workspaces:read')
  @ApiOperation({
    summary:
      'Business detail — metadata and counts only, never invoices/products themselves',
  })
  @ApiResponse({ status: 404, description: 'Business not found' })
  @Get('businesses/:id')
  findBusinessDetail(@Param('id') id: string) {
    return this.adminWorkspacesService.findBusinessDetail(id);
  }

  @ApiBearerAuth()
  @AdminPermission('workspaces:list')
  @ApiOperation({
    summary: 'List families — owner, plan, status, member counts',
  })
  @Get('families')
  listFamilies(@Query() query: AdminWorkspaceQueryDto) {
    return this.adminWorkspacesService.listFamilies(query);
  }

  @ApiBearerAuth()
  @AdminPermission('workspaces:read')
  @ApiOperation({
    summary:
      'Family detail — metadata and counts only, never income/expense/loan records',
  })
  @ApiResponse({ status: 404, description: 'Family not found' })
  @Get('families/:id')
  findFamilyDetail(@Param('id') id: string) {
    return this.adminWorkspacesService.findFamilyDetail(id);
  }

  @ApiBearerAuth()
  @AdminPermission('workspaces:suspend')
  @AdminAuditTarget({ entity: Business })
  @ApiOperation({
    summary: 'Suspend a business — locks out the owner and all staff',
  })
  @ApiResponse({ status: 200, description: 'Business suspended' })
  @Post('businesses/:id/suspend')
  suspendBusiness(
    @CurrentAdmin() admin: AdminUser,
    @Param('id') id: string,
    @Body() dto: SuspendWorkspaceDto,
  ) {
    return this.adminWorkspacesService.suspendBusiness(
      id,
      admin.id,
      dto.reason ?? null,
    );
  }

  @ApiBearerAuth()
  @AdminPermission('workspaces:reactivate')
  @AdminAuditTarget({ entity: Business })
  @ApiOperation({ summary: 'Reactivate a suspended business' })
  @ApiResponse({ status: 200, description: 'Business reactivated' })
  @Post('businesses/:id/reactivate')
  reactivateBusiness(@Param('id') id: string) {
    return this.adminWorkspacesService.reactivateBusiness(id);
  }

  @ApiBearerAuth()
  @AdminPermission('workspaces:suspend')
  @AdminAuditTarget({ entity: Family })
  @ApiOperation({ summary: 'Suspend a family account' })
  @ApiResponse({ status: 200, description: 'Family suspended' })
  @Post('families/:id/suspend')
  suspendFamily(
    @CurrentAdmin() admin: AdminUser,
    @Param('id') id: string,
    @Body() dto: SuspendWorkspaceDto,
  ) {
    return this.adminWorkspacesService.suspendFamily(
      id,
      admin.id,
      dto.reason ?? null,
    );
  }

  @ApiBearerAuth()
  @AdminPermission('workspaces:reactivate')
  @AdminAuditTarget({ entity: Family })
  @ApiOperation({ summary: 'Reactivate a suspended family account' })
  @ApiResponse({ status: 200, description: 'Family reactivated' })
  @Post('families/:id/reactivate')
  reactivateFamily(@Param('id') id: string) {
    return this.adminWorkspacesService.reactivateFamily(id);
  }
}
