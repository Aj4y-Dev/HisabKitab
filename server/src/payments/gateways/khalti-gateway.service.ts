import {
  Inject,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import paymentGatewaysConfig from 'src/config/payment-gateways.config';
import { Payment } from '../entities/payment.entity';
import { rupeesToPaisa } from '../money';
import { GatewayVerificationState } from './gateway-verification-state';
import { GATEWAY_HTTP_TIMEOUT_MS } from './gateway-timeout';

export interface KhaltiInitiateResult {
  paymentUrl: string;
  pidx: string;
  raw: Record<string, unknown>;
}

export interface KhaltiVerificationResult {
  state: GatewayVerificationState;
  raw: Record<string, unknown>;
}

/**
 * Khalti ePayment v2. Unlike eSewa, checkout itself requires one
 * outbound call (initiate) to obtain the pidx + hosted payment_url
 * before the browser can be redirected — see PaymentsService.checkout.
 * Verification is a second, separate call (lookup) made only from
 * PaymentsService.verifyAndTransition, never trusting the callback's
 * own query params for status/amount.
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
        // Khalti amounts are natively paisa — see src/payments/money.ts.
        amount: rupeesToPaisa(Number(payment.amount)),
        purchase_order_id: payment.orderId,
        purchase_order_name: `HisabKitab subscription (${payment.planId})`,
        customer_info: { name: customerName },
      }),
      signal: AbortSignal.timeout(GATEWAY_HTTP_TIMEOUT_MS),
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
   * pidx the callback request itself supplied. Amounts are compared as
   * integer paisa on both sides — Khalti's total_amount is already
   * paisa, so no conversion is needed on its side, only on ours (see
   * src/payments/money.ts); never compared as floats.
   *
   * Maps Khalti's own status vocabulary onto a 3-way outcome:
   *  - Completed (+ matching amount) -> 'completed'
   *  - Pending / Initiated -> 'pending' (not resolved yet — left alone
   *    so a later callback or the reconcile job can check again)
   *  - anything else (Expired, "User canceled", Refunded, or a
   *    Completed with a mismatched amount) -> 'failed', terminal.
   */
  async verifyTransaction(payment: Payment): Promise<KhaltiVerificationResult> {
    const { secretKey } = this.requireCredentials();

    if (!payment.gatewayTxnId) {
      return { state: 'failed', raw: {} };
    }

    const response = await fetch(this.config.khalti.lookupUrl, {
      method: 'POST',
      headers: {
        Authorization: `Key ${secretKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ pidx: payment.gatewayTxnId }),
      signal: AbortSignal.timeout(GATEWAY_HTTP_TIMEOUT_MS),
    });

    const raw = (await response.json()) as Record<string, unknown>;
    const gatewayStatus =
      typeof raw.status === 'string' ? raw.status : 'UNKNOWN';
    const respondedAmountPaisa =
      typeof raw.total_amount === 'number' ? raw.total_amount : null;
    const expectedAmountPaisa = rupeesToPaisa(Number(payment.amount));

    let state: GatewayVerificationState;
    if (!response.ok) {
      state = 'failed';
    } else if (gatewayStatus === 'Completed') {
      state =
        respondedAmountPaisa === expectedAmountPaisa ? 'completed' : 'failed';
    } else if (gatewayStatus === 'Pending' || gatewayStatus === 'Initiated') {
      state = 'pending';
    } else {
      state = 'failed';
    }

    return { state, raw };
  }
}
