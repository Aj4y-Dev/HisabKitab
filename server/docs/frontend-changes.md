# Frontend changes needed

Running list of every backend API change the frontend needs to know about, from the audit-remediation work onward. Updated at the end of every phase — newest phase at the top.

## Phase 4 (payments)

- **New endpoint**: `POST /subscription/checkout` — body `{ planId, billingCycle: 'monthly'|'yearly', gateway: 'ESEWA'|'KHALTI' }`. **There is no `amount` field** — the price always comes from the plans table server-side; sending one anyway gets a `400` (unknown-field rejection), not an ignored value. Response shape depends on the gateway:
  ```json
  // ESEWA
  { "paymentId": "...", "orderId": "...", "gateway": "ESEWA", "amount": 2499, "currency": "NPR",
    "esewa": { "formUrl": "...", "fields": { "amount": "2499.00", "...": "..." } } }
  // KHALTI
  { "paymentId": "...", "orderId": "...", "gateway": "KHALTI", "amount": 2499, "currency": "NPR",
    "khalti": { "paymentUrl": "https://...khalti.../pay/..." } }
  ```
  For eSewa: build a real `<form>` from `esewa.fields` (as hidden inputs, key→value) and submit it to `esewa.formUrl` — don't `fetch()` it, eSewa expects a real browser form POST. For Khalti: just redirect the browser to `khalti.paymentUrl`. Possible errors: `404` (bad `planId`), `503` with a clear message if the selected gateway has no credentials configured on the server.
- **New behavior, not a new endpoint**: after the gateway redirects back, our own server (`GET /payments/callback/{esewa,khalti}`) verifies the transaction server-side and then 302-redirects the browser again, this time to `PAYMENT_SUCCESS_REDIRECT_URL` or `PAYMENT_FAILURE_REDIRECT_URL` (both `?orderId=...`) — configured as frontend routes (defaults `/billing/success` / `/billing/failure`). The frontend never calls the callback URLs itself; it only needs pages at those two routes that read `orderId` from the query string and show an outcome (optionally polling `GET /subscription/me` to confirm the plan actually changed, since the redirect alone doesn't carry plan details).
- **Renewal/upgrade math**: paying while the account's current plan still has time left extends from that `expiresAt`, not from today — e.g. paying for another month with 10 days still remaining on the current period results in `expiresAt` = old `expiresAt` + 1 month, not now + 1 month.
- A completed payment also creates an in-app notification (existing `GET /notifications` / `GET /notifications/unread-count` endpoints from Phase 2 — no new notification endpoint).
- **New admin endpoints** (not frontend-facing, BILLING or SUPER_ADMIN admin role only):
  - `GET /api/admin/v1/payments` — paginated, filters `status`, `gateway`, `accountId`, plus the shared `page`/`limit`/`search`/`from`/`to`. `search` matches `orderId`/`gatewayTxnId`.
  - `GET /api/admin/v1/payments/:id` — detail.
  - `POST /api/admin/v1/payments/:id/mark-refunded` — body `{ reason: string }`. `400` if the payment isn't currently `COMPLETED`.
  - Every payment response (tenant or admin) **never includes the gateway's raw verification payload** — that's stored for audit only, never serialized back.

## Phase 3

- **New endpoint**: `GET /subscription/me` (singular `subscription`, deliberately not under the existing plural `/subscriptions` prefix) — returns the current user's plan, status, billing cycle, dates, and usage-vs-limit for every entitled resource:
  ```json
  {
    "plan": { "id": "...", "type": "free", "name": "Free" },
    "status": "trial",
    "billingCycle": "monthly",
    "startsAt": "...", "expiresAt": "...",
    "usage": [
      { "resource": "business", "limit": 1, "used": 1 },
      { "resource": "family", "limit": 1, "used": 0 },
      { "resource": "staff", "limit": 2, "used": 0 },
      { "resource": "product", "limit": 50, "used": 0 },
      { "resource": "invoice_monthly", "limit": 20, "used": 0 }
    ]
  }
  ```
  `limit: null` means unlimited (Enterprise plan). Usage is account-total across every business/family the account owns, **except `staff`, which is per-business**: the summary shows the single highest staff count across any one of the account's businesses, not the sum across all of them (a create is also checked per-business — see below).
- **New error code on 403**: `PLAN_LIMIT_REACHED` — returned by `POST /businesses`, `POST /families`, `POST /businesses/:businessId/staff`, `POST /businesses/:businessId/products`, and `POST /businesses/:businessId/invoices` once the plan limit for that resource is hit. Body shape: `{ statusCode: 403, message: string, code: 'PLAN_LIMIT_REACHED', resource: string, limit: number, used: number, planExpired: boolean }`. `planExpired: true` means the limit being enforced is actually the Free-plan limit because the account's trial/paid plan lapsed (see expiry behavior below) — same `PLAN_LIMIT_REACHED` code either way, just a different message and this flag. Also possible: `NO_SUBSCRIPTION` (403) if an account somehow has no subscription at all — shouldn't happen for any account created after Phase 3 (every signup gets a trial automatically) or after the one-time backfill script run against existing accounts; only a concern for brand-new test/seed data that skips subscription setup.
- **`staff` is checked per-business, not account-total**: `POST /businesses/:businessId/staff` is limited against how many staff that *one* business has, not the account's total staff count across all its businesses. Every other resource (`business`, `family`, `product`, `invoice_monthly`) stays account-total.
- **Plan expiry now falls back to Free immediately, with no grace period or background job**: the instant a trial or paid plan's `expiresAt` is in the past, every entitlement/feature check for that account is evaluated against the Free plan's limits — computed live on each request, not on a schedule. Existing data is **never** deleted or hidden when a plan expires; only new creates beyond the Free plan's limits are blocked (`PLAN_LIMIT_REACHED`/`FEATURE_NOT_IN_PLAN` with `planExpired: true`). `GET /subscription/me` still reports the account's actual plan/status/dates as stored (e.g. still shows `"pro"`/`"active"` even past `expiresAt`) — only entitlement/feature *enforcement* uses the live Free fallback, not this read endpoint. Renewing/upgrading (Phase 4) clears the condition immediately, no action needed on the frontend's part.
- **Entitlements and features for any `:businessId`/`:familyId`-scoped route are always checked against that workspace's OWNER's plan, never the caller's own account's plan** — e.g. a staff member creating a product in a business they don't own is limited by the business owner's plan, not whatever plan (or lack of one) their own account has. No frontend change needed; noted here only because it affects what error a staff user might see and why.
- **New error code on 403**: `FEATURE_NOT_IN_PLAN` — returned when the account's plan has a boolean feature switched off. Body shape: `{ statusCode: 403, message: string, code: 'FEATURE_NOT_IN_PLAN', feature: string, planExpired: boolean }`. Current feature keys and what's gated by each:
  - `family_module_enabled` — every route under `/families`, `/families/:familyId/...` (members, budgets, bills, loans, savings goals, allowances, goal contributions, family income/expense). Currently **on for every plan** (including Free) — nothing before this phase gated the family module by plan, so this is wired up and ready but not yet restrictive for any tier.
  - `reports_enabled` — report/summary endpoints: `GET /businesses/:businessId/reports/product-sales` (invoice items), `GET /businesses/:businessId/reports/product-costs` (purchase items, OWNER/ADMIN only), `GET /families/:familyId/incomes/summary`, `GET /families/:familyId/expenses/summary`. **Off on Free**, on for every paid plan.
  - `export_enabled` — reserved for CSV/export endpoints. **Off on Free**, on for every paid plan. No export endpoints exist in the API yet, so this has nothing to enforce against today — it's wired up for whenever one is added.
- **Every new account now gets a 14-day FREE-plan trial automatically** the moment signup completes (`POST /auth/set-password`'s success response is unchanged in shape — this happens server-side, nothing new in that response body). A one-time backfill script was also run against every pre-existing account that had no subscription row at all, giving each either a 14-day trial (if signed up in the last 14 days) or a plain active Free subscription (older accounts) — so no existing account should ever see `NO_SUBSCRIPTION`.
- Admin `POST /api/admin/v1/auth/change-password` now also keeps the current admin session and revokes only the others (same fix as the tenant side last phase — it previously logged the admin out of their own request too).
- No change to `POST /subscriptions` / `PATCH /subscriptions/upgrade` — still platform-admin-only, 403 for every tenant (unchanged from Phase 1, now with dedicated test coverage).

## Phase 2.5 (follow-up fixes)

- Tenant `/auth/login` and admin `/api/admin/v1/auth/login` and `/api/admin/v1/auth/verify-mfa` are now confirmed (via e2e test) to actually 429 after their rate limits — no contract change, just confirmation this was really wired up.

## Phase 2.5

- **`family-members` route moved**: `/family-members/:id` → `/families/:familyId/members/:id` (nested, matching every other family resource). It was completely unscoped before (no ownership check at all) — this is the fix.
  - `POST /families/:familyId/members` — `family_id` is no longer accepted in the body (derived from the URL). `account_id` is still required in the body.
  - `PATCH /families/:familyId/members/:id` — `account_id` is no longer accepted (can't re-parent a member to a different account after creation).
- **`GET /businesses/:businessId/audit-logs`** now requires the caller be the business OWNER or an ADMIN-role staff member (was previously open to any authenticated user — a real gap the new tenant-route-guard test caught). Non-owner/non-admin callers now get 403.
- **`GET /families/:familyId/audit-logs`** now requires the caller be a confirmed member of that family (was previously open to anyone). Non-members get 403.
- **New error codes on 403 responses** (body shape `{ statusCode: 403, message: string, code: string }`):
  - `WORKSPACE_SUSPENDED` — a business or family is suspended. Message is always the generic `"This business/family is suspended. Contact support."` — the admin's internal suspension reason is never included.
  - `ACCOUNT_SUSPENDED` — the whole account is suspended (see Phase 2 below). Same generic-message pattern.
- `POST /auth/change-password` no longer revokes the session making the request — only every *other* session. (Previously it logged the caller out too, which was a bug, not the intended behavior.)
- `POST /api/admin/v1/auth/change-password` — same fix on the admin side.
- **New admin endpoints**: `POST /api/admin/v1/accounts/:id/suspend` (body: `{ reason: string }`, reason required), `POST /api/admin/v1/accounts/:id/reactivate`.
- `POST /goals/:goalId/contributions` — now returns 400 if `memberId` doesn't belong to the goal's own family (previously allowed attributing a contribution to a member from an unrelated family).

## Phase 2

- **New tenant endpoints**:
  - `GET /auth/sessions` — list the current user's active sessions (`{ id, device, ipAddress, lastActiveAt, createdAt }[]`).
  - `DELETE /auth/sessions/:id` — revoke one session (404 if it doesn't belong to the caller).
  - `POST /auth/change-password` — body `{ currentPassword, newPassword }`. Requires the current password; revokes other sessions.
  - `GET /notifications` — paginated, query `?page=&limit=`.
  - `GET /notifications/unread-count` — `{ count: number }`.
  - `PATCH /notifications/:id/read` — mark one read.
  - `POST /notifications/read-all` — mark all read.
- **Breaking**: a user's existing refresh-token cookie from before this deploy now gets a clean `401` on `/auth/refresh` instead of ever being honored (the single `users.hashedRefreshToken` column was replaced by a proper multi-session table). Everyone needs to log in again once, after which multiple devices stay independently logged in (a new login no longer silently signs out other devices).
- Login (`POST /auth/login`) now 403s with `ACCOUNT_SUSPENDED` if the account is suspended (previously suspension wasn't checked at the account level at all, only per-business/family).
- Any authenticated request now also gets rejected (401 if the session was revoked, 403 `ACCOUNT_SUSPENDED` if the account was suspended) within ~30 seconds of either happening, rather than waiting for the access token to expire (up to 15 min) or for the next refresh.
- **New admin endpoints**: `POST/GET /api/admin/v1/workspaces/{businesses,families}/:id/{suspend,reactivate}` (admin-only, not frontend-facing, but affects tenant behavior — see `WORKSPACE_SUSPENDED` above).

## Phase 1 (auth foundation + critical fixes)

- **Registration flow now uses a `registrationToken` instead of a raw `userId`** passed between steps — closes an account-takeover bug where a client-supplied `userId` was trusted with no proof of ownership.
  - `POST /auth/register` and `POST /auth/resend-otp` responses: `registrationToken` replaces `userId`.
  - `POST /auth/verify-otp` request body: `{ registrationToken, otp }` replaces `{ userId, otp }`. Response now also includes a fresh `registrationToken` + `nextStep` (it previously returned just `{ message }`).
  - `POST /auth/choose-plan` request body: `{ registrationToken, tenantType }` replaces `{ userId, tenantType }`. Response now also includes a fresh `registrationToken` + `nextStep`.
  - `POST /auth/set-password` request body: `{ registrationToken, password }` replaces `{ userId, password }`.
  - **The frontend's `register/page.tsx` registration flow was updated to match** (its `userId` state became `registrationToken`, captured fresh from every step's response).
- `POST /auth/login`'s 401 body for an account mid-registration no longer includes `userId`/`nextStep` — it's now the same generic `"Invalid email or password"` as a wrong password. (The real owner resumes via `POST /auth/register` with the same email, which still works and now returns a fresh `registrationToken`.)
- **Removed**: `POST /businesses/:businessId/products/:id/stock-in`, `POST .../stock-out`. Use `POST /businesses/:businessId/products/:productId/stock-transactions/{stock-in,stock-out,adjustment}` instead — same `{ quantity, reason }` body shape, now row-locked and ledgered.
- **Removed**: `POST /businesses/:businessId/suppliers/:id/purchases`, `POST .../payments` (were unauthenticated-by-design raw ledger-mutation endpoints, decoupled from any real Purchase record). Use `POST .../suppliers/:id/adjustment` (body `{ amount, reason }`, OWNER/ADMIN only) for manual balance corrections — real purchases/payments now drive the supplier ledger automatically.
- `CreatePurchaseDto` no longer accepts `paymentStatus` (was client-settable, letting a purchase be marked PAID without ever posting a real payment). Accepts an optional `initialPaymentAmount` instead.
- **List endpoints now return `{ data: T[], meta: { page, limit, total } }` instead of a bare array**, and accept `?page=&limit=(≤100)&search=&from=&to=`: `GET /businesses/:businessId/products`, `.../products/low-stock`, `.../categories`, `.../invoices`, `.../stock-transactions`, `.../purchases`, `.../suppliers`, and `GET /businesses/:businessId/customers/:id/khata-entries`.
- `POST /subscriptions` and `PATCH /subscriptions/upgrade` now require platform-admin and 403 for everyone else — there was no self-service plan-upgrade endpoint as of this phase (Phase 3 below adds one properly gated by entitlements/payment).
- Every route now requires a valid access token (401) unless explicitly public (auth endpoints, health check); every `:businessId`/`:familyId`-scoped route now 403/404s a caller who isn't the owner or a linked staff/family member of that workspace (was previously wide open on most routes).
- `PATCH /businesses/:businessId/invoices/:id/status` and `.../purchases/:id/status` now reject an invalid status transition with 400 (e.g. `PAID` → anything).

---

**Still outstanding, not yet built**: Business settings page field mismatch (frontend's `Business` type uses `shopName`/`panVatNumber`/`taxEnabled`/`taxRate`/`invoicePrefix`, none of which exist on the current `businesses` entity) — needs its own pass with explicit approval before changing that contract. Profile, 2FA, delete-account, and appearance/notification-preference *settings UI* endpoints (distinct from the Phase 2 security-event notifications above) are not built yet.
