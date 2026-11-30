import { Controller, Get, Query, Res, Inject } from '@nestjs/common';
import type { Response } from 'express';
import { ApiExcludeController } from '@nestjs/swagger';
import type { ConfigType } from '@nestjs/config';
import { Public } from 'src/auth/decorators/public.decorator';
import { PaymentsService } from './payments.service';
import { PaymentGateway } from './enums';
import paymentGatewaysConfig from 'src/config/payment-gateways.config';

/**
 * These are browser redirect targets, not API calls — eSewa/Khalti send
 * the user's browser here after checkout, so the only thing reachable
 * from the inbound request is orderId (our own id, used only as a
 * lookup key — see PaymentsService.verifyAndTransition for why nothing
 * else in the query string is ever trusted). The response is always a
 * redirect onward to a frontend page, never JSON — and the redirect
 * URL itself never carries anything sensitive: just our own opaque
 * orderId on success, or a short non-sensitive reason code on failure
 * (never an amount, a plan name, or anything gateway-supplied).
 */
@ApiExcludeController()
@Controller('payments/callback')
export class CallbackController {
  constructor(
    private readonly paymentsService: PaymentsService,
    @Inject(paymentGatewaysConfig.KEY)
    private readonly config: ConfigType<typeof paymentGatewaysConfig>,
  ) {}

  private redirectSuccess(res: Response, orderId: string): void {
    const url = new URL('/billing/success', this.config.frontendUrl);
    url.searchParams.set('orderId', orderId);
    res.redirect(302, url.toString());
  }

  private redirectFailed(res: Response, reason: string): void {
    const url = new URL('/billing/failed', this.config.frontendUrl);
    url.searchParams.set('reason', reason);
    res.redirect(302, url.toString());
  }

  private async redirectForOutcome(
    gateway: PaymentGateway,
    orderId: string | undefined,
    res: Response,
  ): Promise<void> {
    if (!orderId) {
      this.redirectFailed(res, 'missing_order_id');
      return;
    }

    try {
      const { success, reason } = await this.paymentsService.handleCallback(
        gateway,
        orderId,
      );
      if (success) {
        this.redirectSuccess(res, orderId);
      } else {
        this.redirectFailed(res, reason ?? 'not_verified');
      }
    } catch {
      // A garbage/unknown orderId, or a gateway/network error while
      // verifying — still just a redirect, never a JSON error body.
      this.redirectFailed(res, 'error');
    }
  }

  @Public()
  @Get('esewa')
  async esewa(
    @Query('orderId') orderId: string | undefined,
    @Res() res: Response,
  ): Promise<void> {
    await this.redirectForOutcome(PaymentGateway.ESEWA, orderId, res);
  }

  @Public()
  @Get('khalti')
  async khalti(
    @Query('orderId') orderId: string | undefined,
    @Res() res: Response,
  ): Promise<void> {
    await this.redirectForOutcome(PaymentGateway.KHALTI, orderId, res);
  }
}
