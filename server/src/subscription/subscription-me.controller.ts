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
import { SubscriptionMeResponseDto } from './dto/subscription-me-response.dto';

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
      "Current user's plan, status, expiry, usage vs. limits for every " +
      'entitled resource, and which on/off features (FeatureKey) the ' +
      'effective plan includes',
  })
  @ApiResponse({ status: 200, type: SubscriptionMeResponseDto })
  @ApiResponse({ status: 404, description: 'No subscription found' })
  @Get('me')
  async me(@CurrentUser() user: AuthUser): Promise<SubscriptionMeResponseDto> {
    const subscription = await this.subscriptionService.findByAccount(user.id);
    const [usage, features, scheduledDowngrade] = await Promise.all([
      this.entitlementService.getUsageSummary(user.id),
      this.entitlementService.getFeatures(user.id),
      this.subscriptionService.getScheduledDowngrade(subscription),
    ]);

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
      features,
      scheduledDowngrade,
    };
  }
}
