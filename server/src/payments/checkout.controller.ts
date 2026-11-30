import { Body, Controller, Param, Post } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { PaymentsService } from './payments.service';
import { CreateCheckoutDto } from './dto/create-checkout.dto';
import { CurrentUser } from 'src/auth/decorators/current-user.decorator';
import type { AuthUser } from 'src/auth/types/auth-user.type';

// Mounted at `subscription` (same prefix as SubscriptionMeController) —
// a separate controller/file so the payments module stays self-contained.
@ApiTags('Subscription')
@ApiBearerAuth()
@ApiResponse({ status: 401, description: 'Missing or invalid access token' })
@Controller('subscription')
export class CheckoutController {
  constructor(private readonly paymentsService: PaymentsService) {}

  @ApiOperation({
    summary:
      'Start a checkout for a plan — amount is always computed server-side from the plans table, never accepted from the client',
  })
  @ApiResponse({ status: 404, description: 'Plan not found' })
  @ApiResponse({
    status: 503,
    description: 'The selected gateway is not configured on this server',
  })
  @Post('checkout')
  checkout(@CurrentUser() user: AuthUser, @Body() dto: CreateCheckoutDto) {
    return this.paymentsService.checkout(user.id, dto);
  }

  @ApiOperation({
    summary:
      'Re-verify a PENDING/EXPIRED payment of your own with the gateway (manual reconciliation — e.g. you closed the tab before the gateway redirected back)',
  })
  @ApiResponse({ status: 404, description: "Payment not found or isn't yours" })
  @Post('payments/:id/check-status')
  checkStatus(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.paymentsService.checkStatus(user.id, id);
  }
}
