import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiResponse, ApiTags } from '@nestjs/swagger';
import { PermissionService } from './permissions.service';
import { CreatePermissionDto } from './dto/create-permission.dto';
import { UpdatePermissionDto } from './dto/update-permission.dto';
import { BulkUpsertPermissionDto } from './dto/bulk-upsert-permission.dto';
import { StaffAccessGuard } from 'src/common/access-control/staff-access.guard';
import { BusinessRoleGuard } from 'src/common/access-control/business-role.guard';
import { RequireBusinessRole } from 'src/common/access-control/business-roles.decorator';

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
  remove(@Param('id') id: string, @Param('staffId') staffId: string) {
    return this.permissionService.remove(id, staffId);
  }
}
