import { Controller, Get, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import { ApiExcludeController } from '@nestjs/swagger';
import type { ConfigType } from '@nestjs/config';
import { Inject } from '@nestjs/common';
import { Public } from 'src/auth/decorators/public.decorator';
import { PaymentsService } from './payments.service';
import { PaymentGateway } from './enums';
import paymentGatewaysConfig from 'src/config/payment-gateways.config';

/**
 * These are browser redirect targets, not API calls — eSewa/Khalti send
 * the user's browser here after checkout, so the only thing reachable
 * from the inbound request is orderId (our own id, used only as a
 * lookup key — see PaymentsService.handleCallback for why nothing else
 * in the query string is ever trusted). The response is always a
 * redirect onward to the frontend's success/failure page, never JSON.
 */
@ApiExcludeController()
@Controller('payments/callback')
export class CallbackController {
  constructor(
    private readonly paymentsService: PaymentsService,
    @Inject(paymentGatewaysConfig.KEY)
    private readonly config: ConfigType<typeof paymentGatewaysConfig>,
  ) {}

  private async redirectForOutcome(
    gateway: PaymentGateway,
    orderId: string | undefined,
    res: Response,
  ): Promise<void> {
    if (!orderId) {
      res.redirect(
        302,
        `${this.config.frontendFailureUrl}?reason=missing_order_id`,
      );
      return;
    }

    const { success } = await this.paymentsService.handleCallback(
      gateway,
      orderId,
    );

    const target = success
      ? this.config.frontendSuccessUrl
      : this.config.frontendFailureUrl;
    res.redirect(302, `${target}?orderId=${orderId}`);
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
