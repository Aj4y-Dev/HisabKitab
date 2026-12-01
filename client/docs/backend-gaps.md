# Backend gaps

The frontend is being built UI-first against mocks. Every gap below is mocked
in `src/mocks/handlers.ts` and marked in the UI with a dev-only "Not wired
yet" badge (`src/components/dev/not-wired-badge.tsx`, hidden in production
builds and when `NEXT_PUBLIC_API_MOCKING` is off). Each entry is the target
contract the real backend should match so swapping the mock for the real
endpoint is a no-op for the UI.

## 1. Public plans listing

`GET /plans` (public, no auth) — used on the pricing page and upgrade dialogs.

```ts
type Plan = {
  id: string;
  name: string;              // "Free" | "Starter" | "Pro" | "Business"
  slug: string;
  priceMonthly: number;       // NPR, 0 for free
  priceYearly: number;
  entitlements: {
    maxBusinesses: number;    // -1 = unlimited
    maxStaffPerBusiness: number;
    maxProductsPerBusiness: number;
    maxInvoicesPerMonth: number;
  };
  features: string[];         // feature flag keys, e.g. "custom_invoice_branding"
  isPopular?: boolean;
};
```

Currently `GET /subscription/me` exists and is used for plan status, but
there is no endpoint to list the available plans themselves.

## 2. Staff invite flow

- `POST /businesses/:businessId/staff/invite` — body `{ email?: string; phone?: string; role: string }` (one of email/phone required). Returns `{ id, status: "pending", invitedAt }`.
- `GET /invite/:token` (public) — resolves an invite token to `{ businessName, role, inviterName, expiresAt }` so the accept page can render context before the user logs in or registers.
- `POST /invite/:token/accept` — body `{}` if already authenticated, or carries through register/login first. Returns the now-active staff membership.

UI: `/invite/[token]` page offers "Log in" or "Register" (reusing existing
auth flows), then calls accept. Staff list page shows pending invites with a
resend/revoke action.

## 3. Permission catalog + effective permissions

- `GET /permissions/catalog` (public or authed) — returns the full set of resources and actions the UI can gate on:
  ```ts
  type PermissionCatalog = {
    resources: {
      key: string;            // "products" | "invoices" | "staff" | ...
      label: string;
      actions: { key: string; label: string }[]; // "view" | "create" | "edit" | "delete"
    }[];
  };
  ```
- `GET /me/permissions?businessId=<id>` — the current user's effective permissions for that business:
  ```ts
  type EffectivePermissions = Record<string, string[]>; // resourceKey -> allowed action keys
  ```

UI hides or disables actions the user lacks permission for (nav items,
buttons, routes) rather than showing them and failing server-side. Until
this exists, staff users are mocked with a fixed "owner" permission set.

## 4. Supplier ledger

`GET /businesses/:businessId/suppliers/:supplierId/ledger` — paginated, same
shape as the existing customer khata ledger:

```ts
type SupplierLedgerEntry = {
  id: string;
  date: string;       // ISO
  type: "purchase" | "payment";
  reference: string;  // purchase number or payment note
  debit: number;       // amount owed to supplier
  credit: number;      // amount paid to supplier
  runningBalance: number;
};
// GET params: page, limit
// response: { data: SupplierLedgerEntry[], meta: { total, page, limit } }
```

## 5. Flat stock-transactions endpoint

`GET /businesses/:businessId/stock-transactions` — paginated, filterable by
product, type, and date range:

```ts
type StockTransaction = {
  id: string;
  productId: string;
  productName: string;
  type: "purchase" | "sale" | "adjustment" | "return";
  quantity: number;    // signed: negative = stock out
  reference: string;   // invoice/purchase number if applicable
  createdAt: string;
};
// GET params: page, limit, productId?, type?, dateFrom?, dateTo?
// response: { data: StockTransaction[], meta: { total, page, limit } }
```

Per the approved plan, the UI does **not** compose this client-side from
separate purchase/invoice data — it waits for this single endpoint.

## 6. Family member `accountId` should be optional

`FamilyMember` currently requires an `accountId` (a real user account) to
create a member. Family workspaces need to support members who don't have
(or don't want) their own login — e.g. a child or a dependent tracked only
for budgeting. Request shape should allow `accountId` to be omitted, with
the member existing as a "tracked only" record until/unless they're invited
to claim an account later.

## 7. Business settings: VAT/tax + invoice prefix fields

`Business` has no fields for:
- `vatNumber` / `panNumber` tax identifiers beyond what's already exposed
- a configurable invoice number prefix (e.g. `INV-`, `KTM-2026-`)
- a default tax rate applied to new invoices

Settings page UI is built with these fields present and editable; they're
mocked as plain strings/numbers on the `Business` object until the backend
adds them.

## 8. Notification preferences — channel matrix hidden

The approved plan hides the per-channel (email/SMS/push) notification
preference matrix because the backend doesn't support per-channel delivery
yet. The UI only exposes the preference toggles the backend actually
persists (per-category on/off). If/when channel-level delivery ships,
the hidden matrix can be re-enabled — the component was built but is not
mounted (see `src/features/settings` notification components).

## 9. Family expense split — equal only

The approved plan limits the UI to equal-split-only for family expenses
("split equally between selected members"), regardless of what the
`FamilyExpense` split model may eventually support (percentage/custom
amounts). No backend change requested here — this is a deliberate UI scope
cut, listed for visibility only.

## 10. Missing Swagger response types (`@ApiResponse` gap)

Discovered while generating the API client: these routes have no declared
response schema, so orval generates `customInstance<void>` and no model
exists for their real shape. Response types were hand-written in
`src/api/manual-types.ts` from known backend behavior and cast with
`as unknown as X` at call sites — working, but fragile to backend changes
that aren't reflected in Swagger:

- `GET /notifications`, `GET /notifications/unread-count`
- `GET /subscription/me`
- Every `/auth/*` POST route: `register`, `verify-otp`, `resend-otp`,
  `choose-plan`, `set-password`, `login`, `refresh`, `forgot-password`,
  `reset-password`, `change-password`, `logout`

Fix: add `@ApiResponse({ type: ... })` (or equivalent DTO) decorators to
these controller methods so orval can generate real types and
`manual-types.ts` can be deleted.

## 11. Nullable fields typed as required strings

`Business` and `Family` expose several fields that are genuinely nullable
server-side but typed as non-nullable `string` in Swagger, so the generated
client treats `null` as a type error:

- `Business.regNumber`, `Business.logoUrl`, `Business.fiscalYear`, `Business.website`
- `Family.photoUrl`, `Family.description`

Worked around in mock fixtures by using `""` instead of `null`. Fix: add
`nullable: true` to these fields' `@ApiProperty()` decorators.

## 12. Customer list is not paginated (note, not a gap)

For the record (contradicts an earlier assumption): `GET
/businesses/:businessId/customers` returns a plain `Customer[]`, not a
paginated envelope. The UI was built against this real shape. No backend
change needed — noting it here so it isn't "fixed" into pagination later
without a matching UI change.
