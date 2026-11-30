import {
  Inject,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import paymentGatewaysConfig from 'src/config/payment-gateways.config';
import { Payment } from '../entities/payment.entity';

export interface KhaltiInitiateResult {
  paymentUrl: string;
  pidx: string;
  raw: Record<string, unknown>;
}

export interface KhaltiVerificationResult {
  verified: boolean;
  gatewayStatus: string;
  raw: Record<string, unknown>;
}

/**
 * Khalti ePayment v2. Unlike eSewa, checkout itself requires one
 * outbound call (initiate) to obtain the pidx + hosted payment_url
 * before the browser can be redirected — see PaymentsService.checkout.
 * Verification is a second, separate call (lookup) made only from
 * PaymentsService.handleCallback, never trusting the callback's own
 * query params for status/amount.
 */
@Injectable()
export class KhaltiGatewayService {
  constructor(
    @Inject(paymentGatewaysConfig.KEY)
    private readonly config: ConfigType<typeof paymentGatewaysConfig>,
  ) {}

  private requireCredentials(): { secretKey: string } {
    const { secretKey } = this.config.khalti;
    if (!secretKey) {
      throw new ServiceUnavailableException(
        'Khalti payment gateway is not configured (KHALTI_SECRET_KEY missing).',
      );
    }
    return { secretKey };
  }

  async initiate(
    payment: Payment,
    returnUrl: string,
    customerName: string,
  ): Promise<KhaltiInitiateResult> {
    const { secretKey } = this.requireCredentials();

    const response = await fetch(this.config.khalti.initiateUrl, {
      method: 'POST',
      headers: {
        Authorization: `Key ${secretKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        return_url: returnUrl,
        website_url: this.config.apiBaseUrl,
        // Khalti amounts are in paisa (1 NPR = 100 paisa).
        amount: Math.round(payment.amount * 100),
        purchase_order_id: payment.orderId,
        purchase_order_name: `HisabKitab subscription (${payment.planId})`,
        customer_info: { name: customerName },
      }),
    });

    const raw = (await response.json()) as Record<string, unknown>;

    if (!response.ok || typeof raw.pidx !== 'string') {
      throw new ServiceUnavailableException(
        'Khalti checkout initiation failed.',
      );
    }

    return {
      paymentUrl: raw.payment_url as string,
      pidx: raw.pidx,
      raw,
    };
  }

  /**
   * Looks the transaction up on Khalti's own lookup endpoint by the
   * pidx WE stored at checkout time (Payment.gatewayTxnId) — never a
   * pidx the callback request itself supplied.
   */
  async verifyTransaction(payment: Payment): Promise<KhaltiVerificationResult> {
    const { secretKey } = this.requireCredentials();

    if (!payment.gatewayTxnId) {
      return { verified: false, gatewayStatus: 'NO_PIDX', raw: {} };
    }

    const response = await fetch(this.config.khalti.lookupUrl, {
      method: 'POST',
      headers: {
        Authorization: `Key ${secretKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ pidx: payment.gatewayTxnId }),
    });

    const raw = (await response.json()) as Record<string, unknown>;
    const status = typeof raw.status === 'string' ? raw.status : 'UNKNOWN';

    // Khalti reports total_amount in paisa — compare against our own
    // recorded amount (also converted to paisa), never anything else.
    const respondedAmountPaisa =
      typeof raw.total_amount === 'number' ? raw.total_amount : null;
    const expectedAmountPaisa = Math.round(payment.amount * 100);

    const verified =
      response.ok &&
      status === 'Completed' &&
      respondedAmountPaisa === expectedAmountPaisa;

    return { verified, gatewayStatus: status, raw };
  }
}
