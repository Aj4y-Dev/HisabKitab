import { registerAs } from '@nestjs/config';

/**
 * Deliberately does NOT throw when credentials are missing (unlike
 * jwt.config.ts) — eSewa/Khalti are optional integrations, and the app
 * must still boot in any environment that hasn't configured them (e.g.
 * CI, a fresh dev checkout). Each gateway service checks for its own
 * required fields at call time and fails closed with a clear error
 * right there — see EsewaGatewayService/KhaltiGatewayService.
 */
export default registerAs('paymentGateways', () => ({
  esewa: {
    merchantCode: process.env.ESEWA_MERCHANT_CODE,
    secretKey: process.env.ESEWA_SECRET_KEY,
    formUrl:
      process.env.ESEWA_FORM_URL ??
      'https://rc-epay.esewa.com.np/api/epay/main/v2/form',
    statusUrl:
      process.env.ESEWA_STATUS_URL ??
      'https://rc.esewa.com.np/api/epay/transaction/status/',
  },
  khalti: {
    secretKey: process.env.KHALTI_SECRET_KEY,
    initiateUrl:
      process.env.KHALTI_INITIATE_URL ??
      'https://dev.khalti.com/api/v2/epayment/initiate/',
    lookupUrl:
      process.env.KHALTI_LOOKUP_URL ??
      'https://dev.khalti.com/api/v2/epayment/lookup/',
  },
  // Where the browser lands after CallbackController handles the
  // gateway's own return — always FRONTEND_URL + a fixed path (never a
  // separately configurable URL), per the Phase 4 payment fixes.
  frontendUrl: process.env.FRONTEND_URL ?? 'http://localhost:3000',
  // Base URL this API is reachable at, used to build the gateway
  // return_url/success_url/failure_url that the gateway redirects back
  // to (our own /payments/callback/:gateway endpoints).
  apiBaseUrl: process.env.API_BASE_URL ?? 'http://localhost:4000',
}));
