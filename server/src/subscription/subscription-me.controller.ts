import { Controller, Get } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { SubscriptionService } from './subscription.service';
import { EntitlementService } from 'src/entitlements/entitlement.service';
import { CurrentUser } from 'src/auth/decorators/current-user.decorator';
import type { AuthUser } from 'src/auth/types/auth-user.type';

// Deliberately a separate controller (mounted at `subscription`, singular
// — not `subscriptions`) rather than another route on
// SubscriptionController, which stays at the existing `subscriptions`
// plural prefix so its current contract doesn't shift under this change.
@ApiTags('Subscription')
@ApiBearerAuth()
@ApiResponse({ status: 401, description: 'Missing or invalid access token' })
@Controller('subscription')
export class SubscriptionMeController {
  constructor(
    private readonly subscriptionService: SubscriptionService,
    private readonly entitlementService: EntitlementService,
  ) {}

  @ApiOperation({
    summary:
      "Current user's plan, status, expiry, and usage vs. limits for every entitled resource",
  })
  @ApiResponse({ status: 404, description: 'No subscription found' })
  @Get('me')
  async me(@CurrentUser() user: AuthUser) {
    const subscription = await this.subscriptionService.findByAccount(user.id);
    const usage = await this.entitlementService.getUsageSummary(user.id);

    return {
      plan: {
        id: subscription.plan.id,
        type: subscription.plan.type,
        name: subscription.plan.name,
      },
      status: subscription.status,
      billingCycle: subscription.billingCycle,
      startsAt: subscription.startsAt,
      expiresAt: subscription.expiresAt,
      usage,
    };
  }
}
