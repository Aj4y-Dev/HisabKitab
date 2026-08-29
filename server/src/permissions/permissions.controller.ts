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
import { PermissionService } from './permissions.service';
import { CreatePermissionDto } from './dto/create-permission.dto';
import { UpdatePermissionDto } from './dto/update-permission.dto';
import { BulkUpsertPermissionDto } from './dto/bulk-upsert-permission.dto';

// Nested under /staff/:staffId/permissions so staffId is always explicit
// in the URL and easy to check against the caller's business ownership.
// @UseGuards(JwtAuthGuard) // TODO: also add a guard/interceptor here verifying
// req.user manages the business that :staffId belongs to — otherwise any
// logged-in user can read or edit another business's staff permissions.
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
