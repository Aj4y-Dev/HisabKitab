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
import { Subscription } from 'src/subscription/entities/subscription.entity';
import { AdminSubscriptionsService } from './admin-subscriptions.service';
import { AdminSubscriptionQueryDto } from './dto/admin-subscription-query.dto';
import { OverrideSubscriptionDto } from './dto/override-subscription.dto';
import { ExtendTrialDto } from './dto/extend-trial.dto';
import { CancelSubscriptionDto } from './dto/cancel-subscription.dto';

// Permission resource is 'subscriptions' — seeded for BILLING
// (list/read/override/extend_trial/cancel) in
// scripts/seed-admin-rbac.ts; SUPER_ADMIN's wildcard covers it too. No
// other role holds any subscriptions:* grant.
@AdminRoute()
@UseGuards(AdminJwtGuard, AdminPermissionGuard)
@AdminAuditTarget({ entity: Subscription })
@ApiTags('Admin Subscriptions')
@Controller('api/admin/v1/subscriptions')
export class AdminSubscriptionsController {
  constructor(
    private readonly adminSubscriptionsService: AdminSubscriptionsService,
  ) {}

  @ApiBearerAuth()
  @AdminPermission('subscriptions:list')
  @ApiOperation({
    summary:
      'List subscriptions — filter by plan, status, or expiring within N days',
  })
  @Get()
  findAll(@Query() query: AdminSubscriptionQueryDto) {
    return this.adminSubscriptionsService.findAll(query);
  }

  @ApiBearerAuth()
  @AdminPermission('subscriptions:read')
  @ApiOperation({ summary: 'Subscription detail — events and payments' })
  @ApiResponse({ status: 404, description: 'Subscription not found' })
  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.adminSubscriptionsService.findOne(id);
  }

  @ApiBearerAuth()
  @AdminPermission('subscriptions:override')
  @ApiOperation({ summary: 'Manually override the plan and/or expiry date' })
  @ApiResponse({ status: 404, description: 'Subscription or plan not found' })
  @Post(':id/override')
  override(
    @CurrentAdmin() admin: AdminUser,
    @Param('id') id: string,
    @Body() dto: OverrideSubscriptionDto,
  ) {
    return this.adminSubscriptionsService.override(id, admin.id, dto);
  }

  @ApiBearerAuth()
  @AdminPermission('subscriptions:extend_trial')
  @ApiOperation({ summary: 'Extend an active trial by N days' })
  @ApiResponse({
    status: 400,
    description: 'Subscription is not currently a TRIAL',
  })
  @Post(':id/extend-trial')
  extendTrial(
    @CurrentAdmin() admin: AdminUser,
    @Param('id') id: string,
    @Body() dto: ExtendTrialDto,
  ) {
    return this.adminSubscriptionsService.extendTrial(
      id,
      admin.id,
      dto.days,
      dto.reason,
    );
  }

  @ApiBearerAuth()
  @AdminPermission('subscriptions:cancel')
  @ApiOperation({ summary: 'Cancel a subscription' })
  @ApiResponse({ status: 400, description: 'Already cancelled' })
  @Post(':id/cancel')
  cancel(
    @CurrentAdmin() admin: AdminUser,
    @Param('id') id: string,
    @Body() dto: CancelSubscriptionDto,
  ) {
    return this.adminSubscriptionsService.cancel(id, admin.id, dto.reason);
  }
}
