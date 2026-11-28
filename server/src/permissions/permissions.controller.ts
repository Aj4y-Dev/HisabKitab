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

// Nested under /staff/:staffId/permissions — StaffAccessGuard resolves
// :staffId to its business and confirms the caller owns/manages that
// business before any handler runs.
@ApiTags('Permissions')
@ApiBearerAuth()
@ApiResponse({ status: 401, description: 'Missing or invalid access token' })
@ApiResponse({
  status: 403,
  description: "Caller doesn't own/manage this staff member's business",
})
@ApiResponse({ status: 404, description: 'Staff member not found' })
@UseGuards(StaffAccessGuard)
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
