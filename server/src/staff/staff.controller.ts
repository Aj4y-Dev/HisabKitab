import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiBearerAuth, ApiResponse, ApiTags } from '@nestjs/swagger';
import { StaffService } from './staff.service';
import { CreateStaffDto } from './dto/create-staff.dto';
import { UpdateStaffDto } from './dto/update-staff.dto';
import { BusinessAccessGuard } from 'src/common/access-control/business-access.guard';
import { EntitlementGuard } from 'src/entitlements/entitlement.guard';
import { RequiresEntitlement } from 'src/entitlements/requires-entitlement.decorator';
import { ResourceType } from 'src/plans/enums';

// Nested under /businesses/:businessId/staff — BusinessAccessGuard
// confirms the caller owns/manages :businessId before any handler runs.
@ApiTags('Staff')
@ApiBearerAuth()
@ApiResponse({ status: 401, description: 'Missing or invalid access token' })
@ApiResponse({
  status: 403,
  description: "Caller doesn't own/manage this business",
})
@ApiResponse({ status: 404, description: 'Business or staff member not found' })
@UseGuards(BusinessAccessGuard)
@Controller('businesses/:businessId/staff')
export class StaffController {
  constructor(private readonly staffService: StaffService) {}

  @UseGuards(EntitlementGuard)
  @RequiresEntitlement(ResourceType.STAFF)
  @Post()
  create(@Param('businessId') businessId: string, @Body() dto: CreateStaffDto) {
    return this.staffService.create(businessId, dto);
  }

  @Get()
  findAll(@Param('businessId') businessId: string) {
    return this.staffService.findAll(businessId);
  }

  @Get(':id')
  findOne(@Param('id') id: string, @Param('businessId') businessId: string) {
    return this.staffService.findOne(id, businessId);
  }

  @Patch(':id')
  update(
    @Param('id') id: string,
    @Param('businessId') businessId: string,
    @Body() dto: UpdateStaffDto,
  ) {
    return this.staffService.update(id, businessId, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id') id: string, @Param('businessId') businessId: string) {
    return this.staffService.remove(id, businessId);
  }
}
