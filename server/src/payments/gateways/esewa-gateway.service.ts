import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { createHmac } from 'crypto';
import { Inject } from '@nestjs/common';
import paymentGatewaysConfig from 'src/config/payment-gateways.config';
import { Payment } from '../entities/payment.entity';
import { parseRupeesToPaisa, rupeesToPaisa } from '../money';
import { GatewayVerificationState } from './gateway-verification-state';
import { GATEWAY_HTTP_TIMEOUT_MS } from './gateway-timeout';

export interface EsewaCheckoutForm {
  formUrl: string;
  fields: Record<string, string>;
}

export interface EsewaVerificationResult {
  state: GatewayVerificationState;
  gatewayTxnId: string | null;
  raw: Record<string, unknown>;
}

/**
 * eSewa ePay v2 integration. Checkout needs no outbound call — the
 * signed form fields are posted straight from the browser to eSewa's
 * own page. Verification DOES require a server-to-server call to
 * eSewa's own status API (never trust the redirect's query params) —
 * see PaymentsService.verifyAndTransition, which calls
 * verifyTransaction() and ignores whatever the callback request itself
 * claims.
 */
@Injectable()
export class EsewaGatewayService {
  constructor(
    @Inject(paymentGatewaysConfig.KEY)
    private readonly config: ConfigType<typeof paymentGatewaysConfig>,
  ) {}

  private requireCredentials(): { merchantCode: string; secretKey: string } {
    const { merchantCode, secretKey } = this.config.esewa;
    if (!merchantCode || !secretKey) {
      throw new ServiceUnavailableException(
        'eSewa payment gateway is not configured (ESEWA_MERCHANT_CODE / ESEWA_SECRET_KEY missing).',
      );
    }
    return { merchantCode, secretKey };
  }

  buildCheckoutForm(payment: Payment, returnUrl: string): EsewaCheckoutForm {
    const { merchantCode, secretKey } = this.requireCredentials();

    // Round-trip through paisa first so the form never carries a
    // float-drifted rupee amount (e.g. 2499.0000000004) — see
    // src/payments/money.ts.
    const totalAmount = (rupeesToPaisa(Number(payment.amount)) / 100).toFixed(
      2,
    );
    const signedFieldNames = 'total_amount,transaction_uuid,product_code';
    const message = `total_amount=${totalAmount},transaction_uuid=${payment.orderId},product_code=${merchantCode}`;
    const signature = createHmac('sha256', secretKey)
      .update(message)
      .digest('base64');

    return {
      formUrl: this.config.esewa.formUrl,
      fields: {
        amount: totalAmount,
        tax_amount: '0',
        total_amount: totalAmount,
        transaction_uuid: payment.orderId,
        product_code: merchantCode,
        product_service_charge: '0',
        product_delivery_charge: '0',
        success_url: returnUrl,
        failure_url: returnUrl,
        signed_field_names: signedFieldNames,
        signature,
      },
    };
  }

  /**
   * Looks the transaction up on eSewa's own status endpoint by our
   * orderId (eSewa calls it transaction_uuid) and the amount WE
   * recorded at checkout — never any amount the callback request
   * itself supplied. Amounts are compared as integer paisa on both
   * sides (eSewa's total_amount is a string, inconsistently formatted
   * — "2499", "2499.0", "2499.00" have all been observed — so it's
   * parsed and converted, never string- or float-compared directly).
   *
   * Maps eSewa's own status vocabulary onto a 3-way outcome:
   *  - COMPLETE (+ matching uuid/amount) -> 'completed'
   *  - PENDING / AMBIGUOUS -> 'pending' (not resolved yet — left alone
   *    so a later callback or the reconcile job can check again; see
   *    PaymentsService.verifyAndTransition)
   *  - anything else (CANCELED, NOT_FOUND, *_REFUND, or a COMPLETE
   *    with a mismatched uuid/amount) -> 'failed', terminal.
   */
  async verifyTransaction(payment: Payment): Promise<EsewaVerificationResult> {
    const { merchantCode } = this.requireCredentials();
    const totalAmount = (rupeesToPaisa(Number(payment.amount)) / 100).toFixed(
      2,
    );

    const url = new URL(this.config.esewa.statusUrl);
    url.searchParams.set('product_code', merchantCode);
    url.searchParams.set('total_amount', totalAmount);
    url.searchParams.set('transaction_uuid', payment.orderId);

    const response = await fetch(url.toString(), {
      method: 'GET',
      signal: AbortSignal.timeout(GATEWAY_HTTP_TIMEOUT_MS),
    });
    const raw = (await response.json()) as Record<string, unknown>;

    const gatewayStatus =
      typeof raw.status === 'string' ? raw.status : 'UNKNOWN';
    const refId = typeof raw.ref_id === 'string' ? raw.ref_id : null;
    const respondedUuid =
      typeof raw.transaction_uuid === 'string' ? raw.transaction_uuid : null;
    const respondedPaisa = parseRupeesToPaisa(raw.total_amount);
    const expectedPaisa = rupeesToPaisa(Number(payment.amount));

    let state: GatewayVerificationState;
    if (!response.ok) {
      state = 'failed';
    } else if (gatewayStatus === 'COMPLETE') {
      state =
        respondedUuid === payment.orderId && respondedPaisa === expectedPaisa
          ? 'completed'
          : 'failed';
    } else if (gatewayStatus === 'PENDING' || gatewayStatus === 'AMBIGUOUS') {
      state = 'pending';
    } else {
      state = 'failed';
    }

    return { state, gatewayTxnId: refId, raw };
  }
}
