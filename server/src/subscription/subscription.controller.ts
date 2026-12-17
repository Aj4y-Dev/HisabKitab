import {
  Body,
  Controller,
  Delete,
  Get,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
} from '@nestjs/swagger';

import { SubscriptionService } from './subscription.service';
import { CreateSubscriptionDto } from './dto/create-subscription.dto';
import { UpdateSubscriptionDto } from './dto/update-subscription.dto';
import { Subscription } from './entities/subscription.entity';

import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthUser } from '../auth/types/auth-user.type';
import { PlatformAdminGuard } from '../auth/guards/platform-admin.guard';

// Protected by the global JwtAuthGuard by default. create()/upgrade() are
// ALSO gated by PlatformAdminGuard — previously any authenticated user
// could PATCH /subscriptions/upgrade with an arbitrary planType and get a
// free upgrade. Real plan changes should come from a verified billing
// webhook (see the TODO on SubscriptionService.upgrade); these two
// endpoints now exist only for a platform admin's manual override.
@ApiTags('Subscription')
@ApiBearerAuth()
@ApiResponse({ status: 401, description: 'Missing or invalid access token' })
@Controller('subscriptions')
export class SubscriptionController {
  constructor(private readonly subscriptionService: SubscriptionService) {}

  @ApiOperation({ summary: "Get the current user's subscription" })
  @ApiResponse({
    status: 200,
    description: 'Subscription found',
    type: Subscription,
  })
  @ApiResponse({ status: 404, description: 'No subscription found' })
  @Get()
  findMine(@CurrentUser() user: AuthUser) {
    return this.subscriptionService.findByAccount(user.id);
  }

  @UseGuards(PlatformAdminGuard)
  @ApiOperation({
    summary: 'Create a subscription for an account (platform admin only)',
  })
  @ApiResponse({
    status: 201,
    description: 'Subscription created successfully',
    type: Subscription,
  })
  @ApiResponse({ status: 403, description: 'Platform admin access required' })
  @ApiResponse({
    status: 409,
    description: 'Account already has a subscription',
  })
  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateSubscriptionDto) {
    return this.subscriptionService.create(user.id, dto);
  }

  @UseGuards(PlatformAdminGuard)
  @ApiOperation({
    summary: "Manually override the current user's plan (platform admin only)",
  })
  @ApiResponse({
    status: 200,
    description: 'Subscription upgraded successfully',
    type: Subscription,
  })
  @ApiResponse({ status: 403, description: 'Platform admin access required' })
  @ApiResponse({ status: 404, description: 'No subscription found' })
  @Patch('upgrade')
  upgrade(@CurrentUser() user: AuthUser, @Body() dto: UpdateSubscriptionDto) {
    return this.subscriptionService.upgrade(user.id, dto);
  }

  @ApiOperation({ summary: "Cancel the current user's subscription" })
  @ApiResponse({
    status: 200,
    description: 'Subscription cancelled successfully',
    type: Subscription,
  })
  @ApiResponse({ status: 404, description: 'No subscription found' })
  @Delete()
  cancel(@CurrentUser() user: AuthUser) {
    return this.subscriptionService.cancel(user.id);
  }
}
