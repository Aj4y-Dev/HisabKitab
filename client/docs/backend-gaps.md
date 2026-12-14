# Backend gaps

The frontend is being built UI-first against mocks. Every gap below is mocked
in `src/mocks/handlers.ts` and marked in the UI with a dev-only "Not wired
yet" badge (`src/components/dev/not-wired-badge.tsx`, hidden in production
builds and when `NEXT_PUBLIC_API_MOCKING` is off). Each entry is the target
contract the real backend should match so swapping the mock for the real
endpoint is a no-op for the UI.

## 1. Public plans listing — DONE (2026-12-10)

`GET /plans` is live, matching the contract below exactly except: `slug`
is the real `PlanType` value (`free`/`basic`/`pro`/`enterprise`), not a
marketing name, and `isPopular` is always absent (no such column exists
yet). See `server/docs/frontend-changes.md` Phase 9.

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

## 2. Staff invite flow — DONE (2026-12-10)

All three routes are live exactly as specified below. One addition not in
the original draft: `POST /businesses/:businessId/staff/:id/invite/resend`
regenerates and re-sends the token (`400` once already accepted, or with
no email on file). Revoke needs no new endpoint — the existing
`DELETE /businesses/:businessId/staff/:id` already removes a pending
invite. Phone-only invites are recorded but not actually delivered
anywhere — no SMS provider exists in this codebase. See
`server/docs/frontend-changes.md` Phase 9.

- `POST /businesses/:businessId/staff/invite` — body `{ email?: string; phone?: string; role: string }` (one of email/phone required). Returns `{ id, status: "pending", invitedAt }`.
- `GET /invite/:token` (public) — resolves an invite token to `{ businessName, role, inviterName, expiresAt }` so the accept page can render context before the user logs in or registers.
- `POST /invite/:token/accept` — body `{}` if already authenticated, or carries through register/login first. Returns the now-active staff membership.

UI: `/invite/[token]` page offers "Log in" or "Register" (reusing existing
auth flows), then calls accept. Staff list page shows pending invites with a
resend/revoke action.

## 3. Permission catalog + effective permissions — DONE (2026-12-10)

Both routes are live matching the contract below exactly. Enforcement is
now real, not just a data model: `GET /permissions/catalog`'s resources
(`products`, `categories`, `customers`, `suppliers`, `invoices`,
`purchases`, `stock`, `khata`, `staff`, `reports`) are each actually
checked by a `PermissionGuard` on every mutation and list/detail read
under `businesses/:businessId/...`. A staff member with no granted
permissions can do nothing on these routes (gets a normal `403`); the
OWNER is never blocked. Managing `Permission` rows is OWNER-only. See
`server/docs/frontend-changes.md` Phase 9.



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
buttons, routes) rather than showing them and failing server-side. Both
routes are now mocked (`src/mocks/handlers.ts`, `permissionsHandlers()`):
the default scenario returns full/"owner" access to every resource+action
in the catalog; the `staff-view` scenario returns a reduced set (notably no
`reports.view`) so permission-gated UI — the business dashboard hiding
revenue KPIs/top products for a non-owner, for instance — can actually be
exercised end to end against something other than the always-owner default.

## 4. Supplier ledger — DONE (2026-12-10)

Live, matching the contract below with two differences: `type` can also
be `"adjustment"` (manual corrections on this ledger, not in the
original draft), and `reference` is always a fallback string (the linked
purchase id, truncated, or `"Adjustment"`) since `Purchase` has no
human-readable purchase number field, unlike `Invoice.invoiceNumber`. See
`server/docs/frontend-changes.md` Phase 9.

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

## 5. Flat stock-transactions endpoint — DONE (2026-12-10)

Live, matching the contract below with two differences: `reference` is
always `null` (no structured invoice/purchase reference id exists on
this table, only a free-text `reason` that may embed one as text, e.g.
`"Invoice INV-000012"`); `performedBy` can be `null` in practice
(SALE/RETURN transactions, written from the invoice flow, never set it).
See `server/docs/frontend-changes.md` Phase 9.

`GET /businesses/:businessId/stock-transactions` — paginated, filterable by
product, type, date range, and who performed it:

```ts
type StockTransaction = {
  id: string;
  businessId: string;
  productId: string;
  productName: string;
  // Corrected in Phase 4 to match the real StockTransactionType enum
  // (src/api/generated/models/stockTransactionType.ts) — the original
  // draft below guessed lowercase values before that model was generated:
  //   type: "purchase" | "sale" | "adjustment" | "return";
  type: "STOCK_IN" | "STOCK_OUT" | "SALE" | "RETURN" | "ADJUSTMENT";
  quantity: number;     // signed: negative = stock decreased
  prevStock: number;
  newStock: number;
  reason: string;
  reference: string | null; // invoice/purchase number if applicable
  performedBy: string;
  createdAt: string;
};
// GET params: page, limit, productId?, type?, performedBy?, from?, to?
// response: { data: StockTransaction[], meta: { total, page, limit } }
```

Per the approved plan, the UI does **not** compose this client-side from
separate purchase/invoice data — it waits for this single endpoint. Mocked
in full in `src/mocks/handlers-business.ts` (stateful, not faker-random —
mutations from stock-in/stock-out/adjustment actually append to this log).

## 6. Family member `accountId` should be optional — DONE (2026-12-10)

`account_id` is now nullable on `FamilyMember` and optional on
`POST /families/:familyId/members`. No claim/invite flow to attach an
account to an existing "tracked only" member exists yet — that's a
future gap, not covered here. See `server/docs/frontend-changes.md`
Phase 9.

`FamilyMember` currently requires an `accountId` (a real user account) to
create a member. Family workspaces need to support members who don't have
(or don't want) their own login — e.g. a child or a dependent tracked only
for budgeting. Request shape should allow `accountId` to be omitted, with
the member existing as a "tracked only" record until/unless they're invited
to claim an account later.

## 7. Business settings: VAT/tax + invoice prefix fields — DONE (2026-12-10)

`vatNumber`/`panNumber` already existed before this pass (this gap's
description was stale). New: `invoiceNumberPrefix` (replaces the
hardcoded `INV-` for that business's invoice numbers once set) and
`defaultTaxRate` — used as the fallback `taxRate` for a new product that
doesn't specify its own, not applied invoice-by-invoice (tax is still
always computed per-line from each product's own `taxRate`). See
`server/docs/frontend-changes.md` Phase 9.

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

## 13. Business overview dashboard aggregate — DONE (2026-12-10)

Live, matching the contract below exactly, including the "trend is
always `trendDays` long regardless of from/to" and "receivables/payables
are current snapshots" rules. Gated by `reports:view` (gap #3) — this is
the real server-side backing for "hide revenue KPIs for a non-owner".
See `server/docs/frontend-changes.md` Phase 9.

`GET /businesses/:businessId/dashboard?from=&to=&trendDays=` — the Phase 4
business overview page intentionally does **not** compose its KPIs client-side
from separate invoice/product/customer/supplier/purchase calls (same
"single endpoint, not client composition" rule as gap #5's stock log) — it
waits for one aggregate response:

```ts
type DashboardSummary = {
  range: { from: string; to: string };
  sales: { total: number; previousTotal: number; changePercent: number };
  cashVsCredit: { cash: number; credit: number };
  receivables: { total: number };
  payables: { total: number };
  // Always `trendDays` long (default 30) regardless of `from`/`to` — the
  // chart's own 7/30-day toggle slices this client-side rather than
  // re-requesting; `previousTotal` per day is the same weekday `trendDays`
  // earlier, for the comparison line.
  salesTrend: { date: string; total: number; previousTotal: number }[];
  needsAttention: {
    lowStockCount: number;
    outOfStockCount: number;
    overdueCustomerCreditCount: number;
    unpaidSupplierPurchasesCount: number;
    draftInvoicesCount: number;
  };
  recentInvoices: {
    id: string; invoiceNumber: string; customerName: string;
    total: number; status: string; createdAt: string;
  }[]; // newest 5, regardless of from/to
  topProducts: { productId: string; name: string; unitsSold: number; revenue: number }[]; // top 5 by revenue, within from/to
};
// GET params: from? (ISO, default start of today), to? (ISO, default now),
// trendDays? (7 | 30, default 30)
```

`sales`/`cashVsCredit`/`topProducts` are scoped to `[from, to]`; `previousTotal`
compares against the immediately preceding period of equal length.
`receivables`/`payables` are current snapshots (not period-scoped — an
outstanding balance doesn't belong to a date range). Mocked in
`src/mocks/handlers-business.ts`, computed from the same seeded dataset
backing products/invoices/customers/suppliers/purchases.

## 14. Stock movements CSV export (superseded by #17/#18)

`GET /businesses/:businessId/stock-transactions/export` doesn't exist on the
real backend. The original mock stubbed this endpoint to always 403; as of
the Phase 4 follow-up fixes, the Export button no longer calls a server
endpoint at all (see #18 — it builds the CSV client-side) and gates itself
proactively on `features.export_enabled` from `/subscription/me` (see #17)
instead of discovering the lock reactively via a 403. The target contract
below is still what a real server endpoint should look like once movement
volume justifies moving the work server-side:
`GET /businesses/:businessId/stock-transactions/export` (same filter params as
the list endpoint in gap #5), gated by the real `export_enabled` entitlement,
streaming a CSV (`date,product,sku,type,quantity,prevStock,newStock,reason,performedBy`)
rather than JSON.

## 15. Bulk "create purchase" from low/out-of-stock selection

The low/out-of-stock page lets staff multi-select products and click "Create
purchase (N)" — there's no endpoint to turn that selection into a draft
purchase order (prefilled supplier/quantities) today, so the dialog is a
placeholder pointing at the existing Purchases page instead. A real version
would want something like `POST /businesses/:businessId/purchases/draft-from-products`
taking `{ productIds: string[] }` and returning a draft purchase (or one per
inferred supplier, if products span suppliers) for the user to review and
confirm.

## 16. Product delete doesn't check for history — DONE (2026-12-10)

`DELETE .../products/:id` now returns `409` ("deactivate it instead") if
the product has any stock transaction, invoice item, or purchase item
referencing it, before `remove()` ever runs. Every product response
(list and detail) now also includes `hasHistory: boolean`, computed the
same way. See `server/docs/frontend-changes.md` Phase 9.

`ProductService.remove()` (server/src/product/product.service.ts) calls
`productRepo.remove(product)` unconditionally — no check for existing stock
transactions, invoice lines, or purchase lines against the product. Depending
on the FK constraints on those tables this either throws an unfriendly raw DB
error (RESTRICT) or silently orphans/cascades related rows (CASCADE) — neither
is the clean `409 "has history, deactivate instead"` the Products UI now
expects. The mock enforces this (`productHasHistory()` in
`src/mocks/handlers-business.ts`, checked in both the DELETE handler and a
`hasHistory` flag returned on every product so the UI can show "Delete" only
when it's actually safe). The real server should add the same check — likely
a single `EXISTS` query across stock_transactions/invoice_items/purchase_items
— and return a 409 with a message, before `remove()` ever runs.

## 17. Feature flags not exposed on GET /subscription/me — DONE (2026-12-10)

`GET /subscription/me` now includes `features: { family_module_enabled, reports_enabled, export_enabled }`
alongside the existing `plan`/`status`/`usage`, via a new
`EntitlementService.getFeatures()`. See
`server/docs/frontend-changes.md` Phase 9.

The server has the full entitlement model for this (`Plan` → `PlanFeature`
rows, keyed by `FeatureKey` — `family_module_enabled` / `reports_enabled` /
`export_enabled`, see `server/scripts/seed-plans.ts`), and
`EntitlementService`/`EntitlementGuard` already use it to gate requests
server-side. But `GET /subscription/me` (`SubscriptionMeController.me()`)
doesn't include any of it in its response — a page can currently only
discover a locked feature by trying the action and catching the resulting
`403 FEATURE_NOT_IN_PLAN`. The mock now adds a `features: Record<FeatureKey, boolean>`
field to `SubscriptionMe` (client/src/api/manual-types.ts), copied exactly
from `seed-plans.ts`'s `FEATURES` table, so the Stock page can show/hide its
Export button proactively instead of only reactively. The real endpoint
should add the equivalent — `this.entitlementService.getFeatures(...)` (or
similar) merged into the response alongside `usage`.

## 18. Stock movements CSV export is built client-side

Per gap #14, there's no server export endpoint at all. Rather than keep
pretending one exists behind a stub mock, the Export button on
`/dashboard/b/[businessId]/stock` now builds the CSV directly from the
already-fetched, already-filtered transaction rows (client-side
`Blob`/`URL.createObjectURL` download) when the current plan's
`export_enabled` is true, and opens the feature-locked dialog directly
(no network round-trip) when it isn't. This is fine for the page sizes this
mock deals with; a real implementation should still move to a server
endpoint once movement history is large enough that "fetch everything,
then filter" stops being reasonable — gap #14's target contract still
applies for that.

## 19. CreateInvoiceDto has no line items at all — DONE (already real; stale gap)

Turned out this was already fully built when this pass started —
`CreateInvoiceDto` already had `items: {productId, quantity, discount?}[]`,
and invoice creation already computed pricing/tax/totals server-side,
deducted stock, wrote a khata credit-sale entry for `CREDIT` invoices,
and did it all in one transaction, exactly matching the "required
contract" the client team asked this pass to confirm. Not built (and not
requested beyond this pass): `unitPrice` override, `status: DRAFT` on
create, `cashReceivedNow`. See `server/docs/frontend-changes.md` Phase 9.

`CreateInvoiceDto` (`customerId?`, `invoiceDiscount?`, `paymentMethod`,
`notes?`) doesn't include anything resembling cart line items, and there's
no separate "add item to invoice" POST endpoint — `invoice-items` only
exposes a GET (list items for an invoice) and a reports endpoint. As written,
the real API has no documented way to create a multi-line invoice at all,
which the POS absolutely needs. The mock's `POST /businesses/:businessId/invoices`
accepts a superset body: `{ customerId?, paymentMethod, invoiceDiscount?,
notes?, status?: "DRAFT"|"ISSUED", items: { productId, quantity, unitPrice?,
discount? }[], cashReceivedNow? }` — `items` and `status` and
`cashReceivedNow` are the three fields with no real equivalent. The real
`CreateInvoiceDto` needs an `items` array added before a POS can be built
against the actual API.

## 20. Invoice has no amountPaid/due, and Customer has no lastActivity — DONE (2026-12-10)

Both halves are live. `Invoice` now has a real `amountPaid` column plus
a non-persisted `due` (`total - amountPaid`) attached on every response;
status is recomputed automatically when a linked khata payment arrives
(see gap #21). `Customer` now has `lastActivityAt`, computed by query
(most recent invoice or khata entry) on every response, not stored. See
`server/docs/frontend-changes.md` Phase 9.

Two small additions the mock makes that the real response shapes don't
have:
- `Invoice` has `status` (including `PARTIALLY_PAID`/`PAID`) but no numeric
  `amountPaid` — there's no way to know *how much* of a partially-paid
  invoice has been collected, which the invoices list/detail pages need for
  their "paid"/"due" columns. The mock adds `amountPaid: number` to every
  invoice response (`SeedInvoice` in `src/mocks/fixtures/business-seed.ts`)
  and keeps it in sync with the khata ledger itself (see gap #21). The real
  `Invoice` entity should expose this directly rather than making the client
  reconstruct it from khata entries.
- `Customer` has no "last activity" field, needed for the customers list's
  "no activity in 30+ days" filter and "last activity" column. The mock adds
  `lastActivityAt: string | null` to every customer response, computed as
  the most recent of that customer's invoices/khata entries. A real
  implementation would most naturally compute this with a query, not store
  it denormalized.

## 21. Recording a payment against a specific invoice has no documented link — DONE (2026-12-10)

This is now the real, documented backend behavior (previously only true
in the mock): `referenceId`, when it resolves to an invoice id on the
same business, applies the payment to that invoice's `amountPaid`/status
atomically with the khata entry. `400` if the invoice is
`CANCELLED`/`DRAFT`/already `PAID`, or the amount exceeds what's due.
See `server/docs/frontend-changes.md` Phase 9.

`POST .../khata/payment` (`RecordEntryDto`: `amount`, `referenceId?`,
`notes?`) has an optional `referenceId`, which strongly suggests payments
*can* be tied to a specific invoice — but nothing in the Swagger surface
says what happens to that invoice's status when they are. The mock treats
`referenceId` as an invoice id when present: it adds the payment amount to
that invoice's `amountPaid` and recomputes its status (`ISSUED` ->
`PARTIALLY_PAID` -> `PAID`) — see `recalculateInvoicePaymentState()` in
`src/mocks/handlers-invoices.ts`, called from the khata payment handler in
`src/mocks/handlers-customers.ts`. Worth confirming this is actually how the
real backend behaves (or documenting it if it doesn't exist yet), since the
invoice detail page's "Record payment" button relies on it.

## 22. Invoice cancellation side effects aren't documented anywhere — DONE (already real; now documented)

This was already fully implemented when this pass started — cancelling
restocks every line and reverses the unpaid khata balance, exactly
matching the gap's proposed contract, all in one transaction. It's now
documented in Swagger (`@ApiOperation` on `PATCH .../invoices/:id/status`)
instead of being an undocumented behavior you'd only discover by reading
the service code. See `server/docs/frontend-changes.md` Phase 9.

Nothing in the Swagger spec says what cancelling an invoice should do to
stock or to a customer's khata balance. The mock's cancel transition
(`PATCH .../invoices/:id/status` with `status: "CANCELLED"`, in
`handlers-invoices.ts`) restocks every line (writing a `RETURN` stock
transaction per line) and, for a credit sale, writes a khata `ADJUSTMENT`
that reverses whatever portion of the invoice total is still unpaid. This is
a reasonable behavior but a product decision, not something read off any
existing spec — worth confirming with whoever owns the real invoice
lifecycle before relying on it.

## 23. CreatePurchaseDto has no line items at all

The same shape of gap invoices' #19 used to be before the backend added
`items` there. `CreatePurchaseDto` (`supplierId`, `purchaseDate`, `tax?`,
`discount?`, `initialPaymentAmount?`) has no line-items field at all, and
there's no separate "add item to a purchase" endpoint — `purchase-items`
only exposes a GET. As written, there's no documented way to create a
multi-line purchase, which the Phase 6 new-purchase page needs. The
mock's `POST /businesses/:businessId/purchases` accepts a superset body:
`{ supplierId, purchaseDate?, tax?, discount?, initialPaymentAmount?,
items: { productId, quantity, unitCost }[], status?: "ORDERED"|"RECEIVED"
}` — `items` and `status` are the two fields with no real equivalent.
The real `CreatePurchaseDto` needs an `items` array added, mirroring
whatever shape `CreateInvoiceDto.items` ended up with.

Separately: `PATCH .../purchases/:id/status` and `POST
.../purchases/:id/payments` are both real and already match what the
mock does (Receive adds stock + a supplier-ledger debit, Cancel reverses
stock and any unpaid remainder, a payment credits the ledger) — these two
were NOT part of this gap, just confirmed real alongside it.

## 24. No reports aggregate endpoint exists

The Phase 6 Reports page (Sales/Products/Profit estimate/Costs/Expenses by
category/Receivables aging/Payables by supplier tabs) has nothing to call
— there's no `/reports`-shaped route anywhere in the Swagger surface, real
or stale-generated. Mocked as one `GET /businesses/:businessId/reports?
from=&to=` aggregate (`src/mocks/handlers-reports.ts`, response shape in
`ReportsSummary`, `client/src/api/manual-types.ts`), computed from the
same seeded dataset backing the dashboard/invoices/purchases/expenses —
same "single endpoint, not client composition" rule as the dashboard
(gap #13, now done) and the flat stock log (gap #5, now done), so every
tab agrees with those other pages for the same date range by
construction. A real implementation should probably split this into
several endpoints (sales trend, product performance, aging, etc.) rather
than one giant aggregate, but one mock endpoint is enough to build the UI
against for now.

## 25. No endpoint for editing a staff member's permissions

`Staff.permissions` (`Permission[]`, `{id, staffId, resource, action,
granted}`) is a real, embedded field, and gap #3 confirms "managing
`Permission` rows is OWNER-only" is already enforced server-side — but
nothing in the Swagger surface says *how* an owner is supposed to change
them. `UpdateStaffDto` only has `name?/phone?/email?/role?/status?`, no
`permissions` field. The mock accepts a `permissions` array on the same
`PATCH .../staff/:id` as a superset of the real `UpdateStaffDto` (same
pattern as the old invoices-items gap): sending it replaces the member's
whole permission set and marks their `role` as `"Custom"` (since they no
longer match a role preset exactly). The real API needs either a
`permissions` field added to `UpdateStaffDto`, or its own dedicated
endpoint (e.g. `PUT .../staff/:id/permissions`).

Also worth a decision either way: the staff invite flow (gap #2) creates
a `Staff` row with a role string but no permissions — the mock flattens
the chosen role's preset into `Permission[]` rows at invite time
(`src/features/staff/role-presets.ts`'s `ROLE_PRESETS`), which assumes
the real backend does something equivalent. Worth confirming.

## 26. Business has no VAT-registered toggle, invoice-number-prefix/default-tax-rate not in the generated client yet

Two different things bundled under one heading since both block the
Phase 6 Business Settings page:

- `invoiceNumberPrefix` and `defaultTaxRate` are confirmed real per gap #7
  but aren't in the generated `Business`/`UpdateBusinessDto` models yet
  (orval's spec snapshot predates them) — mocked as extra fields
  (`BusinessSettingsExtra`, `client/src/api/manual-types.ts`) accepted on
  the same `PATCH /businesses/:id`, cast at call sites.
- `vatRegistered: boolean` is a genuinely new addition, not documented
  anywhere as real or planned. `Business` has `vatNumber` (a string) but
  nothing distinguishing "registered for VAT, number pending" from "not
  VAT-registered at all" — the Settings page's toggle and the A4
  print-invoice's "Tax Invoice" vs "Invoice" heading both need an
  explicit boolean rather than inferring it from whether `vatNumber`
  happens to be set. Mocked as a fourth field alongside the two above.

Also noting: `GET/PATCH /businesses/:id` previously regenerated random
PAN/address/phone on every single call for the seeded demo business
(`biz-1`) — a pre-existing mock bug unrelated to any of the above, fixed
in this pass so Settings edits actually stick (`biz1Business` in
`src/mocks/handlers.ts` is now a stateful, persisted singleton instead of
calling `nepaliBusiness()` fresh per request).

## 27. IRD-compliant invoicing (future, not built)

Noting for later, not building now: Nepal's IRD (Inland Revenue Department)
has specific requirements for legally compliant tax invoices that this phase
doesn't attempt — fiscal-year-scoped invoice numbering (numbering that resets
each Nepali fiscal year, often with the FY encoded in the number itself,
rather than one global incrementing sequence), and CBMS (Central Billing
Monitoring System) real-time sync for VAT-registered businesses. The current
invoice numbering (`INV-00001`, global sequence) and the print templates
(gap-free but not IRD-submitted) are fine for internal use and for this
prototype, but a real compliance pass should revisit both before this is
used for actual tax filing.

## 28. Family member role permissions + `privacyMode` enforcement

`FamilyMember.role` is typed as a bare `string` and `Family.privacyMode`
(`FamilyPrivacyMode`: `PRIVATE` | `SHARED` | `PUBLIC`) exists on the entity,
but nothing on the real backend reads either field — `family-members`,
`family-income`, `family-expense`, and the budgets/bills/loans/savings-goals/
allowances services all return the full dataset to any caller regardless of
who they are. The Phase 7 spec's privacy model (admin sees everything;
adult sees shared items + their own income/expenses/loans, other members'
personal income redacted under `PRIVATE`; child sees only their own
allowance, their own goals, and shared goals — never income/expenses/loans)
is currently enforced **only** in the mock, in `src/mocks/family-privacy.ts`,
and applied before every `HttpResponse.json(...)` in the family handlers so
nothing hidden ever reaches the browser. That's deliberate — the spec
requires hidden data to never render, not just be CSS-hidden — but it means
today it's enforced in exactly one place that isn't the server.

Target contract: `role` should be a real enum (`admin` | `adult` | `child`,
matching `src/mocks/family-role.ts`'s `FamilyViewRole`), and every family
resource endpoint (list and detail) should apply viewer-scoped filtering
server-side, keyed off the **authenticated caller's own** `FamilyMember` row
for that family (not a request param — a non-admin must not be able to pass
`?role=admin`). The exact per-resource rule, mirrored from
`family-privacy.ts`:

```ts
// Resolving "who is the caller, for this family" — looked up server-side
// from the session, never trusted from the request:
type Viewer = { role: "admin" | "adult" | "child"; memberId: string | null }; // null only for admin

// Income: child -> []. Admin -> all, unredacted. Adult -> all rows, but
// another member's `amount` is replaced with `null` (+ `amountHidden: true`)
// when `family.privacyMode === "PRIVATE"`. Row stays in the list either way.
// Expenses / budgets / loans: child -> []. Admin -> all. Adult -> shared
// items (expense.isShared, or budget/loan with no memberId) + their own
// (memberId === viewer.memberId) — another member's personal item is
// dropped from the response entirely, not redacted.
// Bills: child -> []. Admin/adult -> all (bills have no per-member owner).
// Savings goals: child -> shared goals (ownerId === null) + their own
// (ownerId === viewer.memberId). Admin/adult -> all.
// Allowances: child -> only their own (childId === viewer.memberId).
// Admin/adult -> all.
// Members list: never filtered by row, but each member's `monthly_income`
// follows the same redaction rule as income amounts.
```

Mocked in `src/mocks/family-privacy.ts` (the filter functions) and applied
in every `src/mocks/handlers-family-*.ts` / `handlers-{budgets,bills,loans,
savings-goals,allowances}.ts` handler via `getFamilyViewer(dataset)`. The
mock's "view as" toggle (dev-only, `src/mocks/family-role.ts`, exposed in
the scenario toolbar as "View as adult member" / "View as child") stands
in for "the authenticated caller happens to be a non-admin member" — a real
backend has no equivalent toggle, it just always enforces this for whoever
is actually logged in.

## 29. Family overview dashboard aggregate — no endpoint exists

`GET /families/:familyId/dashboard?month=` doesn't exist on the real
backend. The Phase 7 overview page intentionally does **not** compose its
KPIs/due-soon/budget-health/recent-transactions sections client-side from
6+ separate income/expense/budget/bill/loan/savings-goal calls (same
"single endpoint, not client composition" rule as gap #13's business
dashboard) — it waits for one aggregate response, which also keeps
"dashboard and reports agree" trivially true since both derive from the
same computation. For a child viewer the endpoint returns a structurally
smaller payload (`viewerRole: "child"`) rather than the full shape with
fields blanked out, per gap #28's "nothing hidden should even be sent":

```ts
type FamilyDashboard =
  | {
      viewerRole: "child";
      allowance: { amount: number; period: string; spendingLimit: number } | null;
      ownGoals: GoalSummary[];
      sharedGoals: GoalSummary[];
    }
  | {
      viewerRole: "admin" | "adult";
      month: string; // "YYYY-MM" (AD), echoes the resolved query param
      monthLabelBs: string; // e.g. "Mangsir 2082"
      monthLabelAd: string; // e.g. "December 2026"
      kpis: {
        incomeThisMonth: number;
        incomeHidden: boolean; // true if any contributing row was privacy-redacted
        expensesThisMonth: number;
        expensesChangePercent: number | null; // vs previous month; null if no prior-month spend
        savedThisMonth: number; // income - expenses
        savingsRatePercent: number | null;
        budgetRemaining: number; // sum of (limit - spent) across all visible budgets
        budgetLimitTotal: number;
      };
      spendingByCategory: { category: string; amount: number; lastMonthAmount: number; budgetLimit: number | null }[];
      dueSoon: {
        bills: (Bill & { isOverdue: boolean })[]; // due within 7 days or overdue, sorted by dueDate
        loanEmis: { loanId: string; lender: string; emiAmount: number; dueDate: string }[];
      };
      budgetHealth: { budgetId: string; category: string; memberId: string | null; limitAmount: number; spent: number; percent: number; status: "green" | "amber" | "red"; daysLeft: number; pace: "on pace" | "over pace" }[];
      savingsGoalsTop3: GoalSummary[]; // top 3 ACTIVE goals by progress %
      recentTransactions: { type: "income" | "expense"; id: string; date: string; amount: number | null; amountHidden: boolean; label: string; memberId: string | null; memberName: string }[]; // newest 8, mixed
      insights: string[]; // max 2, factual only ("X is N% higher than last month") — no advice tone
      setupChecklist: { hasMembers: boolean; hasIncome: boolean; hasBudget: boolean; hasBills: boolean; hasGoal: boolean } | null; // null once the family has any real data
    };
type GoalSummary = { id: string; name: string; targetAmount: number; currentBalance: number; percent: number };
// GET param: month? ("YYYY-MM", AD, default current month)
```

`month`/`prevMonth` ranges, category totals, budget status/pace, and the
"due soon" window (next 7 days + overdue) are all computed server-side so
the client never re-derives them. Mocked in
`src/mocks/handlers-family-dashboard.ts`, built from the same seeded
dataset backing income/expenses/budgets/bills/loans/savings-goals, and
privacy-filtered per gap #28 before any aggregation happens.

## 30. "Invite to link account" has no real endpoint

The Members page's "Invite to link account" action (for a member created
without an `account_id` — gap #6) has nothing to call on the real backend.
Target: `POST /families/:familyId/members/:id/invite`, no body, 400 with a
field error if the member has neither `email` nor `phone` on file ("Add an
email or phone number before inviting."), otherwise `{ message: string }`
and (in a real implementation) an email/SMS invite that lets that person
claim the member row by creating or linking an account. Mocked as a
superset action in `src/mocks/handlers-family-members.ts`. Phase 8 extends
this into the same generic token/accept flow staff invites use — see
gap #34.

## 31. "Add every month" recurring-income reminder has no real endpoint

The Income add/edit dialog's "Add every month" checkbox is meant to create
a reminder, not an actual recurring transaction (income still gets entered
once per month, manually) — there's no documented backend support for
scheduling that reminder. Target: `POST /families/:familyId/incomes/:id/
recurring-reminder`, no body, `{ message: string }`. Mocked in
`src/mocks/handlers-family-income.ts`, acknowledged but not actually
scheduled (no notification infra to schedule it onto yet — see gap #8 for
the same "channel exists in the UI, not wired to real delivery" shape on
the business side).

## 32. `MarkBillPaidDto` is missing the mark-paid dialog's fields

The real `MarkBillPaidDto` only declares `paidBy`, but the Bills page's
"Mark paid" dialog also collects `amount` (prefilled from the bill, editable),
`date`, and `method` (cash | esewa | khalti | bank | card) — none of those
have a documented home on the endpoint. Target: extend `MarkBillPaidDto` to
`{ paidBy: string; amount?: number; date?: string; method?: string }`
(amount/date/method optional, defaulting to the bill's amount/today/null
respectively when omitted) on `POST /families/:familyId/bills/:id/
mark-paid`. Paying a bill should also create a matching `FamilyExpense`
(same category, amount, date, payer, and method) so a budget scoped to that
category reflects the payment immediately, and — for a recurring bill —
roll `dueDate` forward to the next cycle and reset `status` to `PENDING`.
Mocked in `src/mocks/handlers-bills.ts`.

## 33. Billing: checkout/check-status responses are untyped, and payment history + scheduled downgrade have no endpoint at all

`POST /subscription/checkout` and `POST /subscription/payments/:id/check-
status` are real (`CheckoutController`) — the gap is that Swagger leaves
both responses untyped (`CheckoutControllerCheckout201 = {[key:string]:
unknown}` in the generated client; check-status generates `void`), so
there's no confirmed contract for what either actually returns. Target
shapes, matched exactly by the mock:

```ts
// POST /subscription/checkout — body { planId, billingCycle, gateway }
type CheckoutResponse = {
  paymentId: string;
  orderId: string;
  redirectUrl: string; // the real gateway's hosted payment page
  upgradeWarning: string | null; // e.g. "Your remaining 12 days of Basic will not carry over." — null on a first subscription or a renewal
};

// POST /subscription/payments/:id/check-status
type CheckStatusResponse = {
  status: "completed" | "pending" | "failed" | "expired" | "refunded";
  plan: { id: string; type: string; name: string } | null; // non-null only once status is "completed"
};
```

Three things don't exist on the real backend at all:

- `GET /subscription/payments` (paginated) and `GET /subscription/
  payments/:id` — payment history + the data a receipt print view needs.
  `{ data: PaymentHistoryEntry[]; meta: { page, limit, total } }`, each
  entry `{ id, orderId, planId, planName, billingCycle, gateway, amount,
  status, failureReason: string | null, createdAt, completedAt: string |
  null }`.
- `POST /subscription/downgrade` (body `{ planId, billingCycle }`) —
  schedules a plan change for the current period's end rather than
  charging immediately; no existing endpoint fits this (`subscriptions/
  upgrade` is platform-admin-only per its own Swagger summary, and
  `checkout` implies an immediate payment). Response `{ message,
  scheduledDowngrade }`. `GET /subscription/me` should then surface
  `scheduledDowngrade: { planId, planType, planName, billingCycle,
  effectiveAt } | null` so the billing page and the account-state banner
  can both read it without a second call.
- `POST /subscription/downgrade/cancel` — undoes a scheduled downgrade.

The "what will be over the new plan's limits" preview the downgrade
dialog shows isn't a separate endpoint — it's a plain client-side
comparison of `GET /subscription/me`'s `usage` against the target plan's
`entitlements` (`buildDowngradePreview` in `src/features/billing/
hooks.ts`), both of which the page already has fetched for other reasons.

`GET /subscription/me`'s `usage` map is also extended beyond the three
keys gap #17 originally documented (`business`, `product`, `staff`) to
the full Phase 8 usage row set: `family`, `invoicesThisMonth`,
`storageMb`. Mocked in `src/mocks/handlers-billing.ts` and `src/mocks/
handlers.ts`'s `GET /subscription/me`.

## 34. Family member invite should use the same token flow as staff invites

Gap #2's real `GET /invite/:token` / `POST /invite/:token/accept` only
covers staff invites. Phase 8's `/invite/[token]` page handles both staff
and family-member link invites (gap #30) behind one page, so the target
contract generalizes those two real routes with a `type` discriminant
rather than building a second, parallel invite system:

```ts
type InviteDetails = {
  token: string;
  type: "staff" | "family_member";
  state: "pending" | "expired" | "accepted" | "declined" | "invalid" | "wrong-identity" | "already-member";
  workspaceId: string;
  workspaceName: string;
  inviterName: string;
  role: string;
  invitedIdentity: string | null; // set when state is "wrong-identity" — the email/phone the invite actually names
  expiresAt: string;
};
```

`POST /invite/:token/decline` is also new — the original gap #2 draft only
specified accept. `invitedIdentity` lets the accept page explain *why* a
logged-in user can't accept ("this invite is for someone@else.com") instead
of a generic 403. Mocked in `src/mocks/handlers-invites.ts`;
`handlers-staff.ts`/`handlers-family-members.ts`'s invite-creation handlers
register a token there and return it as a mock-only `inviteUrl` field (a
real backend would only ever deliver the token via email/SMS, never in the
API response — this exists purely so the mock's invite flow is reachable
without a real inbox).

## 35. Global search has no endpoint

Neither `GET /businesses/:id/search` nor `GET /families/:id/search` exist.
Target: `?q=<string>` (empty/missing `q` returns `{ groups: [] }`),
response `{ groups: { type: string; label: string; items: { id, type,
title, subtitle: string | null, href }[] }[] }` — business groups over
products/customers/invoices/suppliers/purchases (plus "page"/"action"
groups built from the same nav/quick-action list the sidebar and ⌘K
already use), family groups over members/bills/savings-goals (plus
page/action groups). The family endpoint applies the same role-based
privacy as every other family resource (`family-privacy.ts`) — a child
querying anything gets no `member` group at all and only their own/shared
savings goals, not a redacted row. Mocked in `src/mocks/handlers-search.ts`.

## 36. `GET /auth/sessions` doesn't flag the caller's own session

Real and already covers the Security page's session list, but nothing in
the response says which row is the session the request itself is using —
the UI has no way to show a "This device" badge or stop someone from
"signing out" their own current session via the generic revoke button.
Target: add `isCurrent: boolean` to each row (`AccountSessionRow`'s
existing fields — `id`, `device`, `ipAddress`, `lastActiveAt`,
`createdAt` — are all real `AccountSession` entity columns already).
`DELETE /auth/sessions/:id` should 400 if `id` resolves to the caller's
own session, with a message pointing at Logout instead. No bulk "revoke
all other sessions" endpoint is needed — the Security page already gets
the same result by calling the existing single-revoke endpoint once per
non-current row. Mocked in `src/mocks/handlers-security.ts`.

## 37. No account-level security/activity-log endpoint

`server/src/audit-logs` only exposes per-workspace logs (`GET
/businesses/:id/audit-logs`, `GET /families/:id/audit-logs`, gap #10's
sibling) — there's nothing for the account-level events `TenantSecurity
EventsService` already writes (`LOGIN`, `LOGIN_FAILED`, `LOGIN_NEW_DEVICE`,
`PASSWORD_CHANGE`, `PASSWORD_RESET`, `SESSION_REVOKED`, `EMAIL_CHANGE` —
these rows already exist in `audit_logs` with `workspaceType`/
`workspaceId` null, per that service's own comments). Target: `GET
/auth/security-events?page=&limit=&action=`, response `{ data: {
id, action, ipAddress: string | null, device: string | null, createdAt
}[]; meta: { page, limit, total } }`, filtered to the caller's own
`actorId` server-side. Mocked in `src/mocks/handlers-security.ts`.

## 38. No tenant self-service "delete account" endpoint

Nothing under `src/accounts`/`src/users` exists at all — there's no
authenticated-user profile/account controller on the real backend, so
"delete my account" (Settings > Security's danger zone) has nowhere to
go. Target: `POST /auth/delete-account`, body `{ email: string; password:
string }` (re-validates both match the caller's own account), 401 if the
password is wrong. Behavior per the Phase 8 spec: starts a 30-day grace
period, suspends every business/family the account owns immediately
(staff/family members notified), permanently deletes everything after 30
days unless support is contacted. Response `{ message: string }`. Mocked
in `src/mocks/handlers-security.ts` — the mock doesn't actually suspend
anything (that would make the rest of the demo unusable), just validates
the two fields and acknowledges.

## 39. `GET /businesses` / `GET /families` don't say what role the caller holds

Both list/detail endpoints return bare entities with no field for "what is
the authenticated caller's role in this workspace" — the workspace
switcher and Profile's "My workspaces" list (Phase 8) need this to show
Owner/Manager/Member and to decide whether "Leave workspace" applies
(never for an Owner). Target: add `myRole: "Owner" | "Manager" | "Member"`
(or whatever the real role taxonomy ends up being — Staff.role values for
a business, FamilyMember.role for a family) to each row, derived
server-side from the caller's own Staff/FamilyMember record, never from a
request param. A real "leave workspace" endpoint is needed too —
`POST /businesses/:id/leave` / `POST /families/:id/leave` — for a non-
owner to remove their own membership.

Mocked in `src/mocks/handlers.ts` (`businessMyRole`/`familyMyRole`): since
the mock always logs in as the same single account (the owner of biz-1/
fam-1), there's no second real account to actually demonstrate a non-
owner's view with — `myRole` instead piggybacks on two existing dev-only
toggles that already simulate "the caller isn't the owner" for other
purposes: the "staff-view" scenario (business) and the family workspace's
"view as adult/child" role (family). The mocked `POST .../leave` endpoints
acknowledge the action but don't remove fam-1/biz-1 from the list, since
those are fixed demo seeds every other page's testing depends on staying
present.
