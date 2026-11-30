# Manual sandbox payment test (eSewa + Khalti)

This is a manual end-to-end check against each gateway's real sandbox —
not run by the automated suite (`test/phase4-payments.e2e-spec.ts` mocks
both gateways' HTTP calls instead, so it never actually talks to eSewa
or Khalti). Run this once per gateway after any change to
`src/payments/gateways/*` or the checkout/callback flow.

## Prerequisites

- `.env` has real sandbox credentials:
  - `ESEWA_MERCHANT_CODE` / `ESEWA_SECRET_KEY` — eSewa's publicly
    documented EPAYTEST sandbox pair works for this (merchant code
    `EPAYTEST`, secret key `8gBm/:&EnhH.1/q`).
  - `KHALTI_SECRET_KEY` — a real test secret key from a Khalti merchant
    test account (dashboard → test credentials). The placeholder in
    `.env.example` will not work against Khalti's real sandbox.
- `API_BASE_URL` is a URL the gateway's own servers can actually reach
  (`http://localhost:4000` will NOT work for eSewa/Khalti — they redirect
  the *user's browser* back to it, which works, but they do not call it
  server-to-server, so localhost is fine for the callback itself; what
  needs to be reachable from the public internet is nothing in this
  flow except the browser doing the redirect — confirm this still holds
  if that assumption ever changes).
- `FRONTEND_URL` points at a running frontend with `/billing/success`
  and `/billing/failed` pages (even simple placeholder pages are enough
  — this test only needs to see which one the browser lands on).
- The API is running (`pnpm run start:dev`) and the dev DB has at least
  one non-Free plan seeded (`pnpm run seed:plans`).
- A real tenant account exists and is logged in, with an access token
  in hand (via `/auth/login` or the frontend's own login flow).

## eSewa sandbox test

1. `POST /subscription/checkout` with `{ "planId": "<a non-Free plan's id>", "billingCycle": "monthly", "gateway": "ESEWA" }`, bearer token = the tenant's access token.
2. Response has `esewa.formUrl` and `esewa.fields`. Build a real HTML form (hidden inputs, one per `fields` key) and submit it via a real browser `POST` to `formUrl` — curling this endpoint does not work, eSewa expects an actual browser form submission.
3. eSewa's sandbox UI appears. Use eSewa's documented test MPIN/OTP for the EPAYTEST merchant (their own sandbox docs list the test login — look for "eSewa ID: 9806800001..9806800005", MPIN `1122`, OTP `123456` at the time of writing; eSewa may change these, check their current integration docs if this fails).
4. Complete the payment. eSewa redirects the browser to our own `GET /payments/callback/esewa?...` — watch the API logs; it should call eSewa's `transaction/status` endpoint and log the verification result.
5. The browser lands on `FRONTEND_URL/billing/success?orderId=...`.
6. Confirm in the DB: `payments` row for that `orderId` has `status = 'COMPLETED'`, `gateway_txn_id` populated (eSewa's `ref_id`), `verified_at` set. `subscriptions` row for the account has the new `plan_id`/`expires_at`.
7. `GET /subscription/me` with the same token reflects the new plan.

## Khalti sandbox test

1. `POST /subscription/checkout` with `{ "planId": "<a non-Free plan's id>", "billingCycle": "monthly", "gateway": "KHALTI" }`.
2. Response has `khalti.paymentUrl` (no form to build — just open it in a browser, or `curl -L` it to confirm it resolves to Khalti's hosted checkout page).
3. Use Khalti's documented test payment instrument (their sandbox test-mode docs list a test khalti ID/MPIN — check Khalti's current merchant docs, since these rotate).
4. Complete the payment. Khalti redirects to our `GET /payments/callback/khalti?...`.
5. Same checks as eSewa above — `payments` row COMPLETED with `gateway_txn_id` = Khalti's `pidx`, subscription updated, browser on `/billing/success`.

## Also worth checking by hand at least once

- **Cancel/abandon the payment** on the gateway's own page instead of completing it — confirm the browser lands on `FRONTEND_URL/billing/failed?reason=...` and the `payments` row is `FAILED`, not silently left `PENDING` forever.
- **Reconciliation**: start a checkout, close the browser tab before the gateway redirects back (simulating a lost callback), then call `POST /subscription/payments/:id/check-status` yourself with the payment's id — it should re-verify with the real gateway and reach the same end state the callback would have.
- **Refund**: after a real COMPLETED sandbox payment, go into the gateway's own merchant/sandbox dashboard and issue the refund there — **this API never moves real money**, `POST /api/admin/v1/payments/:id/mark-refunded` only updates our own records (and, unless `keepAccess: true`, ends the subscription period). The actual refund-the-money step always happens manually in eSewa's or Khalti's merchant dashboard.
