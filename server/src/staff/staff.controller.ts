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
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { StaffService } from './staff.service';
import { CreateStaffDto } from './dto/create-staff.dto';
import { UpdateStaffDto } from './dto/update-staff.dto';
import { InviteStaffDto } from './dto/invite-staff.dto';
import { StaffInviteCreatedDto } from './dto/staff-invite-response.dto';
import { BusinessAccessGuard } from 'src/common/access-control/business-access.guard';
import { EntitlementGuard } from 'src/entitlements/entitlement.guard';
import { RequiresEntitlement } from 'src/entitlements/requires-entitlement.decorator';
import { ResourceType } from 'src/plans/enums';
import { PermissionGuard } from 'src/permissions/permission.guard';
import { RequiresPermission } from 'src/permissions/requires-permission.decorator';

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

  @UseGuards(EntitlementGuard, PermissionGuard)
  @RequiresEntitlement(ResourceType.STAFF)
  @RequiresPermission('staff', 'create')
  @Post()
  create(@Param('businessId') businessId: string, @Body() dto: CreateStaffDto) {
    return this.staffService.create(businessId, dto);
  }

  @UseGuards(EntitlementGuard, PermissionGuard)
  @RequiresEntitlement(ResourceType.STAFF)
  @RequiresPermission('staff', 'create')
  @ApiOperation({
    summary: 'Invite a staff member by email or phone',
    description:
      'Creates an INVITED staff record (no linked account yet) and, if ' +
      'an email was given, sends an accept link. See GET /invite/:token ' +
      'and POST /invite/:token/accept for the rest of the flow.',
  })
  @ApiResponse({ status: 201, type: StaffInviteCreatedDto })
  @ApiResponse({
    status: 400,
    description: 'Neither email nor phone was given',
  })
  @Post('invite')
  invite(
    @Param('businessId') businessId: string,
    @Body() dto: InviteStaffDto,
  ) {
    return this.staffService.invite(businessId, dto);
  }

  @UseGuards(PermissionGuard)
  @RequiresPermission('staff', 'edit')
  @ApiOperation({ summary: 'Resend a pending invite' })
  @ApiResponse({ status: 201, type: StaffInviteCreatedDto })
  @ApiResponse({
    status: 400,
    description: 'Already accepted, or no email on file to resend to',
  })
  @Post(':id/invite/resend')
  resendInvite(
    @Param('id') id: string,
    @Param('businessId') businessId: string,
  ) {
    return this.staffService.resendInvite(id, businessId);
  }

  @UseGuards(PermissionGuard)
  @RequiresPermission('staff', 'view')
  @Get()
  findAll(@Param('businessId') businessId: string) {
    return this.staffService.findAll(businessId);
  }

  @UseGuards(PermissionGuard)
  @RequiresPermission('staff', 'view')
  @Get(':id')
  findOne(@Param('id') id: string, @Param('businessId') businessId: string) {
    return this.staffService.findOne(id, businessId);
  }

  @UseGuards(PermissionGuard)
  @RequiresPermission('staff', 'edit')
  @Patch(':id')
  update(
    @Param('id') id: string,
    @Param('businessId') businessId: string,
    @Body() dto: UpdateStaffDto,
  ) {
    return this.staffService.update(id, businessId, dto);
  }

  @UseGuards(PermissionGuard)
  @RequiresPermission('staff', 'delete')
  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id') id: string, @Param('businessId') businessId: string) {
    return this.staffService.remove(id, businessId);
  }
}
