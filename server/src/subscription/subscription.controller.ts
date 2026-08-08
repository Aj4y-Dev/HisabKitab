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

import { AccessTokenGuard } from '../auth/guards/access-token.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { JwtPayload } from '../auth/types/jwt-payload.type';

@ApiTags('Subscription')
@ApiBearerAuth()
@Controller('subscriptions')
@UseGuards(AccessTokenGuard)
export class SubscriptionController {
  constructor(private readonly subscriptionService: SubscriptionService) {}

  @ApiOperation({ summary: "Get the current user's subscription" })
  @ApiResponse({ status: 200, description: 'Subscription found' })
  @ApiResponse({ status: 404, description: 'No subscription found' })
  @Get()
  findMine(@CurrentUser() user: JwtPayload) {
    return this.subscriptionService.findByAccount(user.sub);
  }

  @ApiOperation({ summary: 'Create a subscription (internal/admin use)' })
  @ApiResponse({
    status: 201,
    description: 'Subscription created successfully',
  })
  @Post()
  create(@CurrentUser() user: JwtPayload, @Body() dto: CreateSubscriptionDto) {
    return this.subscriptionService.create(user.sub, dto);
  }

  @ApiOperation({ summary: "Upgrade or change the current user's plan" })
  @ApiResponse({
    status: 200,
    description: 'Subscription upgraded successfully',
  })
  @ApiResponse({ status: 404, description: 'No subscription found' })
  @Patch('upgrade')
  upgrade(@CurrentUser() user: JwtPayload, @Body() dto: UpdateSubscriptionDto) {
    return this.subscriptionService.upgrade(user.sub, dto);
  }

  @ApiOperation({ summary: "Cancel the current user's subscription" })
  @ApiResponse({
    status: 200,
    description: 'Subscription cancelled successfully',
  })
  @ApiResponse({ status: 404, description: 'No subscription found' })
  @Delete()
  cancel(@CurrentUser() user: JwtPayload) {
    return this.subscriptionService.cancel(user.sub);
  }
}
