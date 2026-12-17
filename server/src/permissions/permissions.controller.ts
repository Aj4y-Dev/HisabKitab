import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Put,
  Param,
  Delete,
  Req,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiBearerAuth, ApiResponse, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { PermissionService } from './permissions.service';
import { CreatePermissionDto } from './dto/create-permission.dto';
import { UpdatePermissionDto } from './dto/update-permission.dto';
import { BulkUpsertPermissionDto } from './dto/bulk-upsert-permission.dto';
import { ReplacePermissionsDto } from './dto/replace-permissions.dto';
import { StaffAccessGuard } from 'src/common/access-control/staff-access.guard';
import { BusinessRoleGuard } from 'src/common/access-control/business-role.guard';
import { RequireBusinessRole } from 'src/common/access-control/business-roles.decorator';
import { CurrentUser } from 'src/auth/decorators/current-user.decorator';
import type { AuthUser } from 'src/auth/types/auth-user.type';
import { extractRequestMeta } from 'src/common/utils/request-meta.util';

// Nested under /staff/:staffId/permissions — StaffAccessGuard resolves
// :staffId to its business and confirms the caller owns/manages that
// business before any handler runs. OWNER-only (BusinessRoleGuard) on
// every route, not merely on mutations: granting Permission rows is how
// every other @RequiresPermission(...) check in the app is satisfied, so
// if a staff member could reach this controller at all, they could grant
// themselves (or another staff member) full access — there's no
// "permissions" resource in the catalog a staff member could ever hold
// precisely to keep that escalation path closed.
@ApiTags('Permissions')
@ApiBearerAuth()
@ApiResponse({ status: 401, description: 'Missing or invalid access token' })
@ApiResponse({
  status: 403,
  description:
    "Caller doesn't own this staff member's business (requires the OWNER role)",
})
@ApiResponse({ status: 404, description: 'Staff member not found' })
@UseGuards(StaffAccessGuard, BusinessRoleGuard)
@RequireBusinessRole('OWNER')
@Controller('staff/:staffId/permissions')
export class PermissionController {
  constructor(private readonly permissionService: PermissionService) {}

  @Post()
  create(@Param('staffId') staffId: string, @Body() dto: CreatePermissionDto) {
    return this.permissionService.create({ ...dto, staffId });
  }

  @Post('bulk')
  bulkUpsert(
    @Param('staffId') staffId: string,
    @Body() dto: BulkUpsertPermissionDto,
  ) {
    return this.permissionService.bulkUpsert(staffId, dto.permissions);
  }

  @Get()
  findAll(@Param('staffId') staffId: string) {
    return this.permissionService.findAllForStaff(staffId);
  }

  @Patch(':id')
  update(
    @Param('id') id: string,
    @Param('staffId') staffId: string,
    @Body() dto: UpdatePermissionDto,
  ) {
    return this.permissionService.update(id, staffId, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id') id: string, @Param('staffId') staffId: string) {
    return this.permissionService.remove(id, staffId);
  }

  @ApiResponse({
    status: 400,
    description:
      'The grant list includes a resource:action pair not in the catalog',
  })
  @Put()
  replaceAll(
    @Param('staffId') staffId: string,
    @Body() dto: ReplacePermissionsDto,
    @CurrentUser() user: AuthUser,
    @Req() req: Request,
  ) {
    return this.permissionService.replaceAll(
      staffId,
      dto.permissions,
      user.id,
      extractRequestMeta(req),
    );
  }

  @ApiResponse({
    status: 400,
    description:
      "No default permission set exists for this staff member's role",
  })
  @Post('reset-to-role-defaults')
  resetToRoleDefaults(
    @Param('staffId') staffId: string,
    @CurrentUser() user: AuthUser,
    @Req() req: Request,
  ) {
    return this.permissionService.resetToRoleDefaults(
      staffId,
      user.id,
      extractRequestMeta(req),
    );
  }
}
