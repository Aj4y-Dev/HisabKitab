import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { PaymentsService } from './payments.service';
import { CreateCheckoutDto } from './dto/create-checkout.dto';
import { PaymentHistoryQueryDto } from './dto/payment-history-query.dto';
import { PaginatedPaymentHistoryDto } from './dto/payment-history-entry.dto';
import { SubscriptionService } from 'src/subscription/subscription.service';
import { ScheduleDowngradeDto } from 'src/subscription/dto/schedule-downgrade.dto';
import { ScheduleDowngradeResponseDto } from 'src/subscription/dto/schedule-downgrade-response.dto';
import { CheckStatusResponseDto } from './dto/check-status-response.dto';
import { CheckoutResponseDto } from './dto/checkout-response.dto';
import { CurrentUser } from 'src/auth/decorators/current-user.decorator';
import type { AuthUser } from 'src/auth/types/auth-user.type';
import { MessageResponseDto } from 'src/common/dto/message-response.dto';

// Mounted at `subscription` (same prefix as SubscriptionMeController) —
// a separate controller/file so the payments module stays self-contained.
@ApiTags('Subscription')
@ApiBearerAuth()
@ApiResponse({ status: 401, description: 'Missing or invalid access token' })
@Controller('subscription')
export class CheckoutController {
  constructor(
    private readonly paymentsService: PaymentsService,
    private readonly subscriptionService: SubscriptionService,
  ) {}

  @ApiOperation({
    summary:
      'Start a checkout for a plan — amount is always computed server-side from the plans table, never accepted from the client',
  })
  @ApiResponse({ status: 404, description: 'Plan not found' })
  @ApiResponse({
    status: 503,
    description: 'The selected gateway is not configured on this server',
  })
  @ApiResponse({ status: 201, type: CheckoutResponseDto })
  @Post('checkout')
  checkout(@CurrentUser() user: AuthUser, @Body() dto: CreateCheckoutDto) {
    return this.paymentsService.checkout(user.id, dto);
  }

  @ApiOperation({
    summary:
      'Re-verify a PENDING/EXPIRED payment of your own with the gateway (manual reconciliation — e.g. you closed the tab before the gateway redirected back)',
  })
  @ApiResponse({ status: 404, description: "Payment not found or isn't yours" })
  @ApiResponse({ status: 201, type: CheckStatusResponseDto })
  @Post('payments/:id/check-status')
  checkStatus(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.paymentsService.checkStatus(user.id, id);
  }

  @ApiOperation({ summary: 'Your own payment/receipt history, paginated' })
  @ApiResponse({ status: 200, type: PaginatedPaymentHistoryDto })
  @Get('payments')
  listPayments(
    @CurrentUser() user: AuthUser,
    @Query() query: PaymentHistoryQueryDto,
  ) {
    return this.paymentsService.findHistoryForAccount(user.id, query);
  }

  @ApiOperation({ summary: 'One payment/receipt of your own, in detail' })
  @ApiResponse({ status: 404, description: "Payment not found or isn't yours" })
  @Get('payments/:id')
  getPayment(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.paymentsService.findHistoryEntryForAccount(user.id, id);
  }

  @ApiOperation({
    summary:
      'Schedule a downgrade to a cheaper plan, effective at the end of the current paid period — no payment required',
  })
  @ApiResponse({ status: 201, type: ScheduleDowngradeResponseDto })
  @ApiResponse({
    status: 400,
    description: 'The target plan is not cheaper than the current one',
  })
  @ApiResponse({
    status: 404,
    description: 'No subscription found, or plan not found',
  })
  @Post('downgrade')
  scheduleDowngrade(
    @CurrentUser() user: AuthUser,
    @Body() dto: ScheduleDowngradeDto,
  ) {
    return this.subscriptionService.scheduleDowngrade(user.id, dto);
  }

  @ApiOperation({ summary: 'Cancel a previously scheduled downgrade' })
  @ApiResponse({
    status: 201,
    description: 'Scheduled downgrade cancelled',
    type: MessageResponseDto,
  })
  @ApiResponse({
    status: 400,
    description: 'There is no scheduled downgrade to cancel',
  })
  @ApiResponse({ status: 404, description: 'No subscription found' })
  @Post('downgrade/cancel')
  cancelScheduledDowngrade(@CurrentUser() user: AuthUser) {
    return this.subscriptionService.cancelScheduledDowngrade(user.id);
  }
}
