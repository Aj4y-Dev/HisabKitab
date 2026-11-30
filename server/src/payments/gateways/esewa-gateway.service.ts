import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { createHmac } from 'crypto';
import { Inject } from '@nestjs/common';
import paymentGatewaysConfig from 'src/config/payment-gateways.config';
import { Payment } from '../entities/payment.entity';

export interface EsewaCheckoutForm {
  formUrl: string;
  fields: Record<string, string>;
}

export interface EsewaVerificationResult {
  verified: boolean;
  gatewayStatus: string;
  gatewayTxnId: string | null;
  raw: Record<string, unknown>;
}

/**
 * eSewa ePay v2 integration. Checkout needs no outbound call — the
 * signed form fields are posted straight from the browser to eSewa's
 * own page. Verification DOES require a server-to-server call to
 * eSewa's own status API (never trust the redirect's query params) —
 * see PaymentsService.handleCallback, which calls verifyTransaction()
 * and ignores whatever the callback request itself claims.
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

    const totalAmount = payment.amount.toFixed(2);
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
   * itself supplied. Only COMPLETE with a matching transaction_uuid
   * counts as verified.
   */
  async verifyTransaction(payment: Payment): Promise<EsewaVerificationResult> {
    const { merchantCode } = this.requireCredentials();
    const totalAmount = payment.amount.toFixed(2);

    const url = new URL(this.config.esewa.statusUrl);
    url.searchParams.set('product_code', merchantCode);
    url.searchParams.set('total_amount', totalAmount);
    url.searchParams.set('transaction_uuid', payment.orderId);

    const response = await fetch(url.toString(), { method: 'GET' });
    const raw = (await response.json()) as Record<string, unknown>;

    const status = typeof raw.status === 'string' ? raw.status : 'UNKNOWN';
    const refId = typeof raw.ref_id === 'string' ? raw.ref_id : null;
    const respondedUuid =
      typeof raw.transaction_uuid === 'string' ? raw.transaction_uuid : null;

    const verified =
      response.ok && status === 'COMPLETE' && respondedUuid === payment.orderId;

    return { verified, gatewayStatus: status, gatewayTxnId: refId, raw };
  }
}
