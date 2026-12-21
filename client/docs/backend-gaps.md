# Backend gaps

The frontend is being built UI-first against mocks. Every gap below is mocked
in `src/mocks/handlers.ts` and marked in the UI with a dev-only "Not wired
yet" badge (`src/components/dev/not-wired-badge.tsx`, hidden in production
builds and when `NEXT_PUBLIC_API_MOCKING` is off). Each entry is the target
contract the real backend should match so swapping the mock for the real
endpoint is a no-op for the UI.

## Status summary (2026-12-16)

Every gap below now carries an explicit `DONE`, `REMAINING`, or `N/A`
tag in its heading. `N/A` means it was never a backend gap at all (a
deliberate UI scope note, e.g. #8/#9/#12) — nothing to build. The
`REMAINING` items, in rough priority order for blocking real (non-
mocked) frontend integration:

- **#15 — no "bulk create purchase from selection" endpoint.** The
  low-stock page's "Create purchase (N)" action is a placeholder
  linking to the Purchases page instead of a real draft-purchase flow.
- **#31 — recurring-income reminder has no endpoint.** The "Add every
  month" checkbox acknowledges but schedules nothing real.
- **#14/#18 — stock-transactions CSV export has no server endpoint.**
  Not currently blocking — the Export button already works via a
  client-side CSV build — but revisit once movement history outgrows
  "fetch everything, then filter."
- **#26 (second half) — `invoiceNumberPrefix`/`defaultTaxRate` are
  real on the backend but missing from the generated client models**
  (orval's spec snapshot predates them) — a client-generation gap, not
  a backend one; regenerating the client should resolve it without any
  server change.
- **#27 — IRD-compliant invoicing is explicitly deferred**, not a
  backend oversight — fiscal-year invoice numbering and CBMS sync are
  future scope, noted for whenever this moves toward real tax filing.
- **Admin API (`/api/admin/v1/**`) Swagger completeness is unaudited**
  — ~37 admin routes still have no typed response (confirmed by the
  same completeness test #10 added, deliberately scoped to the tenant
  API only). Tracked in `admin-backend-gaps.md`, not here.

Everything else — including the six items closed out in the prior
pass (payment history/scheduled downgrade, account security events,
tenant self-delete, global search, the relation-safety hardening) and
the final group closed out in this one (staff permission editing #25,
reports aggregates #24, every tenant Swagger response type #10, every
nullable-field type #11) — is now fully real and e2e-tested. The
`client/src/api/manual-types.ts` workaround and its mock-fixture
`""`-instead-of-`null` counterparts can both be retired once the
client regenerates against the real spec.

### Quick-reference table

"Status" here means confirmed real against the backend's own code/docs — none of this has been verified through an actual live integration run yet, since the frontend is still mock-first end to end. `n/a` rows were never real gaps (a deliberate UI scope note). Full context for every row is in its numbered section below.

| # | Title | Priority | Status |
|---|---|---|---|
| 1 | Public plans listing | Low | done in backend |
| 2 | Staff invite flow | Low | done in backend |
| 3 | Permission catalog + effective permissions | Low | done in backend |
| 4 | Supplier ledger | Low | done in backend |
| 5 | Flat stock-transactions endpoint | Low | done in backend |
| 6 | Family member `accountId` should be optional | Low | done in backend |
| 7 | Business settings: VAT/tax + invoice prefix fields | Low | done in backend |
| 8 | Notification preferences — channel matrix hidden | N/A | n/a |
| 9 | Family expense split — equal only | N/A | n/a |
| 10 | Missing Swagger response types (`@ApiResponse` gap) | Low | done in backend |
| 11 | Nullable fields typed as required strings | Low | done in backend |
| 12 | Customer list is not paginated (note, not a gap) | N/A | n/a |
| 13 | Business overview dashboard aggregate | Low | done in backend |
| 14 | Stock movements CSV export (superseded by #17/#18) | Low | open |
| 15 | Bulk "create purchase" from low/out-of-stock selection | Medium | open |
| 16 | Product delete doesn't check for history | Low | done in backend |
| 17 | Feature flags not exposed on GET /subscription/me | Low | done in backend |
| 18 | Stock movements CSV export is built client-side | Low | open |
| 19 | CreateInvoiceDto has no line items at all | Low | done in backend |
| 20 | Invoice has no amountPaid/due, and Customer has no lastActivity | Low | done in backend |
| 21 | Recording a payment against a specific invoice has no documented link | Low | done in backend |
| 22 | Invoice cancellation side effects aren't documented anywhere | Low | done in backend |
| 23 | CreatePurchaseDto has no line items at all | Low | done in backend |
| 24 | No reports aggregate endpoint exists | Low | done in backend |
| 25 | No endpoint for editing a staff member's permissions | Low | done in backend |
| 26 | Business has no VAT-registered toggle | Low | done in backend |
| 27 | IRD-compliant invoicing (future, not built) | Low | open |
| 28 | Family member role permissions + `privacyMode` enforcement | Low | done in backend |
| 29 | Family overview dashboard aggregate | Low | done in backend |
| 30 | "Invite to link account" has no real endpoint | Low | done in backend |
| 31 | "Add every month" recurring-income reminder has no real endpoint | Medium | open |
| 32 | `MarkBillPaidDto` is missing the mark-paid dialog's fields | Low | done in backend |
| 33 | Billing: checkout/check-status responses are untyped, and payment history + scheduled downgrade have no endpoint at all | Low | done in backend |
| 34 | Family member invite should use the same token flow as staff invites | Low | done in backend |
| 35 | Global search has no endpoint | Low | done in backend |
| 36 | `GET /auth/sessions` doesn't flag the caller's own session | Low | done in backend |
| 37 | No account-level security/activity-log endpoint | Low | done in backend |
| 38 | No tenant self-service "delete account" endpoint | Low | done in backend |
| 39 | `GET /businesses` / `GET /families` don't say what role the caller holds | Low | done in backend |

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

## 8. Notification preferences — channel matrix hidden — N/A (not a backend gap)

The approved plan hides the per-channel (email/SMS/push) notification
preference matrix because the backend doesn't support per-channel delivery
yet. The UI only exposes the preference toggles the backend actually
persists (per-category on/off). If/when channel-level delivery ships,
the hidden matrix can be re-enabled — the component was built but is not
mounted (see `src/features/settings` notification components).

## 9. Family expense split — equal only — N/A (not a backend gap)

The approved plan limits the UI to equal-split-only for family expenses
("split equally between selected members"), regardless of what the
`FamilyExpense` split model may eventually support (percentage/custom
amounts). No backend change requested here — this is a deliberate UI scope
cut, listed for visibility only.

## 10. Missing Swagger response types (`@ApiResponse` gap) — DONE (2026-12-16)

Every tenant-API route now has an explicit `@ApiResponse({ type: ... })`
(or `@ApiPaginatedResponse(...)`) naming a real class — including the
ones originally called out here (`GET /notifications`, `GET
/notifications/unread-count`, `GET /subscription/me`, every `/auth/*`
POST route) and ~25 more found by a full sweep: `/subscriptions`
(plural, platform-admin CRUD), `/staff/:staffId/permissions` +
`/permissions/catalog`, the customer purchase/credit-purchase/payment
routes, the family-member delete/invite routes, `/invite/:token/
decline`, every `reports/*`/`*/summary`/`budgets/:id/progress` route,
`/subscription/payments/:id/check-status`, `/subscription/downgrade/
cancel`, and `GET /businesses`/`GET /families` (their `myRole`-
augmented list shape was a plain TS intersection type, which Swagger
can't introspect — now a real `BusinessWithMyRoleDto`/
`FamilyWithMyRoleDto` class).

A few routes that previously returned nothing at all (`void` —
`suppliers/:id/adjustment`, the customer purchase/payment trio,
`staff/:staffId/permissions/:id` delete, `families/:familyId/
members/:id` delete) now correctly respond `204 No Content` instead of
an undocumented `200`/`201` with an empty body — the response shape
itself didn't change, this just makes the status code match what was
always actually returned.

**`client/src/api/manual-types.ts`'s workaround can be deleted** once
the client regenerates against the real spec — confirmed by a new e2e
test (`server/test/openapi-response-schemas.e2e-spec.ts`) that runs a
real `nest build` (into its own throwaway, auto-cleaned directory —
isolated from the project's shared `dist/`, so it can never collide
with a concurrent build elsewhere) rather than importing `AppModule`
from source the way every other e2e spec does — many response classes
have no explicit `@ApiProperty()` at all and rely on the Nest CLI's
`@nestjs/swagger` plugin to infer them, which only runs during a real
build, not under ts-jest. The test fails if any tenant operation's 2xx
response resolves to an empty schema. Scoped to the tenant API only —
the admin surface (`/api/admin/v1/**`) still has ~37 routes without a response
type; that's `admin-backend-gaps.md` territory, not audited in this
pass.

## 11. Nullable fields typed as required strings — DONE (2026-12-16)

`Business` and `Family`'s genuinely-nullable string columns are now
typed `string | null` on the entity (previously just `string` despite
the underlying DB column being `nullable: true`) — the Nest CLI
Swagger plugin infers `nullable: true` in the generated schema from
that TS type directly, so the generated client no longer treats a real
`null` response as a type error. Covers the two originally named
(`Business.regNumber`/`logoUrl`/`fiscalYear`/`website`,
`Family.photoUrl`/`description`) plus every other same-shaped field
on both entities that had the identical bug but wasn't separately
called out: `Business.panNumber`/`vatNumber`/`businessType`/
`industry`/`currency`/`timezone`/`language`/`address`/
`contactNumber`/`email`; `Family.country`/`currency`/`timezone`/
`language`/`address`. No behavior change (these columns were already
nullable at the DB/runtime level) — purely a type/Swagger-accuracy
fix, confirmed by a full project typecheck finding zero call sites
that assumed non-null.

The mock fixture workaround (`""` instead of `null`) can be retired
once the client regenerates — `null` is now a documented, valid value
for these fields instead of a type error.

## 12. Customer list is not paginated (note, not a gap) — N/A (not a backend gap)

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

## 14. Stock movements CSV export (superseded by #17/#18) — REMAINING (future; client-side workaround in place, see #18)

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

## 15. Bulk "create purchase" from low/out-of-stock selection — REMAINING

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

## 18. Stock movements CSV export is built client-side — REMAINING (future; client-side workaround already in place)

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

## 23. CreatePurchaseDto has no line items at all — DONE (already real; stale gap)

Turned out this was already fully built when this pass started, same
shape as gap #19's "already real" finding — `CreatePurchaseDto` already
had `items: {productId, quantity, unitCost}[]` (`ArrayMinSize(1)`), and
`PurchaseService.create()` already builds `PurchaseItem` rows from it,
computes totals, writes stock, and records the supplier-ledger entry in
one transaction. Covered by the existing e2e suite (`group3-gaps.e2e-
spec.ts`'s supplier-ledger test creates a purchase via `items`). Not
built (not requested): a `status: "ORDERED"|"RECEIVED"` field on create
— purchases are always created `ORDERED` and transition via the real,
separate `PATCH .../purchases/:id/status` endpoint instead.

Separately: `PATCH .../purchases/:id/status` and `POST
.../purchases/:id/payments` are both real and already match what the
mock does (Receive adds stock + a supplier-ledger debit, Cancel reverses
stock and any unpaid remainder, a payment credits the ledger) — these two
were NOT part of this gap, just confirmed real alongside it.

## 24. No reports aggregate endpoint exists — DONE (2026-12-16)

Real now, as a new `src/reports` module — split into one endpoint per
report tab (the "probably split this up" note from the original draft)
rather than the mock's single giant aggregate, each gated by
`FeatureKey.REPORTS` (`reports_enabled`) and, for business routes,
`reports:view` (same permission catalog entry `GET .../reports/
product-sales` already used). Every aggregate is computed in SQL
(`GROUP BY`/`SUM`/`date_trunc`), never by loading the underlying
transactional rows into the app — new indexes were added on every
table these queries filter/group by
(`expenses(business_id,date)`, `customers(business_id)`,
`family_incomes(family_id,date)`, `family_expenses(family_id,date)`,
`budgets/bills/loans/savings_goals(family_id)`).

Business — `GET businesses/:businessId/reports/...`:
- `sales-summary?from=&to=&groupBy=day|week|month` — `{ buckets: {
  period, cash, credit, total, invoiceCount }[] }`. "Cash vs credit"
  is `paymentMethod != 'CREDIT'` vs `= 'CREDIT'` (any immediate-payment
  method — card/eSewa/bank transfer included — counts as "cash" in
  this split, matching the existing CREDIT-triggers-a-khata-entry
  convention).
- `product-performance?from=&to=` — `{ products, topMovers,
  slowMovers }`, every active product including zero-sold ones (a
  product that never sold is the slowest mover there is, not silently
  absent). Reuses the existing `GET .../reports/product-sales`
  aggregate internally rather than re-deriving it.
- `profit-estimate?from=&to=` — `{ revenue, cogs, expenses, profit }`.
  COGS = units sold in range × each product's **average cost to
  date** (reuses the existing `GET .../reports/product-costs`
  aggregate, OWNER/ADMIN-only data, internally — so is this report;
  see permission note below).
- `receivables-aging` — `{ customers: { customerId, customerName,
  current, days31To60, days61To90, days90Plus, total }[], totals }`.
  Real deviation: the `Invoice` entity has no due-date column, so age
  buckets from `now() - invoice.createdAt`, not a due date.
- `payables-by-supplier` — `{ suppliers: { supplierId, supplierName,
  outstanding }[], total }`, straight from `Supplier.outstanding` (the
  same already-maintained ledger column `DashboardService`'s payables
  figure sums) — no separate aging requested for this one.
- `expenses-by-category?from=&to=` — `{ categories: { category,
  total }[] }`.

Family — `GET families/:familyId/reports/...` (every route also
requires `FeatureKey.FAMILY_MODULE`, stacked with `REPORTS`):
- `monthly-summary?from=&to=` — `{ months: { month, income, expenses,
  net }[] }`. Child: always `[]`. Adult under `PRIVATE` privacy mode:
  income is their **own only** — summing everyone's true income into
  one visible total would let them back out another member's hidden
  amount by subtraction, the exact side-channel `family-privacy.ts`'s
  per-row redaction exists to prevent. Expenses always follow the
  normal shared-or-own row rule regardless of privacy mode.
- `income?from=&to=` — `{ bySource, byMember }`. `bySource` is a
  household-level total never attributed to one person, so it's shown
  in full to any non-child viewer even under `PRIVATE` mode (matching
  `visibleIncomes`'s own "household awareness survives" rule).
  `byMember` reuses the existing `GET families/:familyId/incomes/
  summary` endpoint's logic exactly (same redaction: another member's
  total is `null` + `totalHidden: true` under `PRIVATE`).
- `expenses-by-category?from=&to=` — `{ categories }`, shared-or-own
  per row (same rule as the existing expense list), expressed directly
  in the SQL `WHERE` clause rather than filtering loaded rows.
- `budget-vs-actual` — `{ budgets: { budgetId, category, memberId,
  limitAmount, spent, remaining, percentUsed }[] }`, one aggregate SUM
  per visible budget (reuses the existing per-budget `GET .../budgets/
  :id/progress` logic) — a family's budget count is always small, so
  this stays a handful of SUMs, never a full expense scan.
- `debt-overview` — `{ loans: { type, lender, principal, remaining,
  count }[], totalPrincipal, totalRemaining }`, grouped by type+lender.
  Child: `[]`. Adult: only their own loans. Admin: every loan.

One permission nuance caught and fixed during this pass:
`profit-estimate` internally reuses `product-costs`' average-cost
data, which `PurchaseItemController` restricts to OWNER/ADMIN as
margin-sensitive — `profit-estimate` now carries that exact same
`OWNER`/`ADMIN` restriction (on top of `reports:view`), not just the
plain `reports:view` every other business report here needs. A staff
member with only `reports:view` gets `403` on this one route
specifically.

Covered by `server/test/reports.e2e-spec.ts` — every number in every
test is hand-computed from the seeded fixture, not just a 200 check.
See `server/docs/frontend-changes.md`.

## 25. No endpoint for editing a staff member's permissions — DONE (2026-12-16)

`PUT /staff/:staffId/permissions` and `POST /staff/:staffId/permissions/
reset-to-role-defaults` are both real now, on the existing
`PermissionController` (nested at `staff/:staffId/permissions`, not
under `businesses/:businessId/...` — there's no businessId in that
URL at all, the same real-route-shape deviation every other
permissions route already has).

**Deliberate deviation from the instruction's "owner or `staff:manage`"
access rule — OWNER-only instead, matching every other route on this
controller.** `PermissionController`'s own existing guard comment
explains why: editing `Permission` rows IS the privilege-escalation
path those guards exist to close — if a staff member with a
`staff:edit` grant could reach this endpoint, they could grant
themselves (or anyone) full access to everything, including
`staff:delete`, bypassing the owner's RBAC intent entirely. There is
also no `staff:manage` action in the real catalog (`staff`'s actions
are the plain CRUD set: view/create/edit/delete) — the closest
existing permission is `staff:edit`, which is exactly the one this
change can't safely delegate. Confirmed with a new e2e test: granting
a staff member `staff:edit` (the broadest plausible delegation) still
gets `403` on both new routes.

- `PUT /staff/:staffId/permissions` — body `{ permissions: {
  resource, action, granted }[] }`, the **full** grant list: every
  catalog resource:action pair not present (or present with
  `granted: false`) ends up ungranted. `400` if any pair isn't in
  `PERMISSION_CATALOG` (`isKnownPermission`) — rejected wholesale,
  never partially applied. Takes effect immediately — there's no
  permission cache anywhere in this codebase to invalidate;
  `PermissionGuard` already re-reads the DB on every request.
- `POST /staff/:staffId/permissions/reset-to-role-defaults` —
  replaces the whole grant set with the preset for the staff member's
  current `role` string (`src/permissions/role-presets.ts`, server
  side, case-insensitive match). `400` if the role doesn't match any
  known preset (resetting to "nothing" would silently revoke
  everything, worse than saying there's no default). The server's
  presets are trimmed to the real catalog's resources/actions — the
  client's own `role-presets.ts` additionally references
  `expenses`/`settings` resources and `invoices:edit_price`/
  `invoices:cancel`/`khata:adjust`/`suppliers:adjust` actions that
  don't exist in the real catalog at all (see gap #3's catalog
  mismatch) — those extra actions are simply never grantable via
  either new route until the catalog itself grows them.
- Both write a tenant `audit_logs` row (`action: PERMISSION_CHANGE`,
  `entityType: 'Staff'`, `entityId: staffId`) with a new `before`/
  `after` JSONB snapshot of the granted set
  (`{ granted: ["resource:action", ...] }`) — `audit_logs.before`/
  `after` are new columns on the tenant audit log (mirroring
  `admin_audit_logs`' existing before/after), added specifically for
  this gap; nothing else writes them yet.

Also resolved in passing: the staff invite flow (gap #2) still creates
a `Staff` row with no `Permission` rows at all — an owner must call
`reset-to-role-defaults` (or `PUT .../permissions` directly) after
inviting someone for their grants to match their role, there's no
automatic seeding at invite time. Worth a follow-up if that gap matters
for the invite UX.

Covered by six new tests in
`server/test/permissions-and-product-history.e2e-spec.ts`. See
`server/docs/frontend-changes.md`.

## 26. Business has no VAT-registered toggle — DONE (2026-12-15); invoice-number-prefix/default-tax-rate generated-client gap still open

Two different things bundled under one heading, now in different states:

- `invoiceNumberPrefix` and `defaultTaxRate` are confirmed real per gap #7
  but still aren't in the generated `Business`/`UpdateBusinessDto` models
  (orval's spec snapshot predates them) — still mocked as extra fields
  (`BusinessSettingsExtra`, `client/src/api/manual-types.ts`) accepted on
  the same `PATCH /businesses/:id`, cast at call sites. Not touched in
  this pass — a client-generation gap, not a backend one.
- `vatRegistered: boolean` is now real: a new `Business.vatRegistered`
  column (`vat_registered`, `NOT NULL DEFAULT false`), accepted on both
  `POST /businesses` and `PATCH /businesses/:id` (`CreateBusinessDto`,
  `UpdateBusinessDto` is `PartialType` of it) and returned on every
  business response. Distinguishes "registered for VAT, number pending"
  from "not VAT-registered at all" explicitly, rather than inferring it
  from whether `vatNumber` happens to be set. Confirmed with an e2e test
  (create with it `true`, GET reflects it, PATCH flips it to `false`).
  See `server/docs/frontend-changes.md`.

Also noting: `GET/PATCH /businesses/:id` previously regenerated random
PAN/address/phone on every single call for the seeded demo business
(`biz-1`) — a pre-existing mock bug unrelated to any of the above, fixed
in this pass so Settings edits actually stick (`biz1Business` in
`src/mocks/handlers.ts` is now a stateful, persisted singleton instead of
calling `nepaliBusiness()` fresh per request).

## 27. IRD-compliant invoicing (future, not built) — REMAINING (future; explicitly deferred)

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

## 28. Family member role permissions + `privacyMode` enforcement — DONE (2026-12-15)

`FamilyMember.role` is now a real enum (`FamilyMemberRole`: `admin` |
`adult` | `child`, `src/family-members/entities/family-member.entity.ts`),
validated on create/update. The caller's own `Viewer` (`{ role,
memberId }`) is resolved server-side, never from a request param, by
`FamilyAccessService.resolveAccessContext()` — never trusting
`family.accountId === userId` vs. a `FamilyMember` row's own
`account_id` — and is now centralized rather than re-derived per
controller: `FamilyAccessGuard`/`GoalAccessGuard` resolve it once per
request and stash both the viewer and `family.privacyMode` on
`request.familyViewer`/`request.familyPrivacyMode`. A globally
registered `FamilyPrivacyInterceptor` then runs any response from a
route decorated `@FamilyPrivacyResource(...)` through the matching
`visible*` filter in `family-privacy.util.ts` automatically — a
controller added later without this decorator fails safe (nothing
filtered because nothing was asked for) rather than silently shipping
unfiltered.

**Every family sub-resource now enforces this**, not just the
dashboard aggregate (gap #29):
- `family-income`, `family-expense`, `budgets`, `bills`, `loans`,
  `savings-goals`, `allowances`, `family-members` — list and detail
  endpoints all run through `@FamilyPrivacyResource(...)`; a detail
  endpoint filtered down to nothing 404s rather than confirming the
  row exists.
- `goals/:goalId/contributions` — `GoalAccessGuard` resolves the
  viewer via the goal's own `familyId` and 404s outright if the goal
  itself isn't visible to this viewer at all; the contribution list
  itself is hidden entirely from a child (a contribution reveals a
  specific member's amount/date — the same sensitivity income/expenses
  redact-or-drop for a child). New: `visibleGoalContributions`.
- A savings goal's embedded `contributions` (only present on
  `GET .../savings-goals/:id`) are stripped to `[]` for a child viewer
  even when the parent goal itself is a visible shared goal — the
  generic row filter can't reach nested data, so this one case is
  handled directly in `SavingsGoalController.findOne`.
- The two report/summary endpoints (`family-income`'s
  `getMemberSummary`, `family-expense`'s `getCategorySummary`) are
  aggregates, not rows — `FamilyPrivacyInterceptor` can't filter a
  number — so each now takes the viewer directly and applies the
  equivalent rule before summing: income's per-member total follows
  the same PRIVATE-mode redaction as an individual income row; expense
  totals are computed only from the rows `visibleExpenses` would
  already show that viewer, never from every row in the family.
  `budget.getProgress`'s `{limitAmount, spent, ...}` (also not a row)
  404s up front if the specific budget isn't visible to the caller,
  but its `spent` figure still sums the TRUE total once visibility
  passes — a shared budget's progress must stay accurate regardless of
  who's looking, same rule the dashboard's `budgetHealth` already
  follows.
- **Child write access: none except where explicitly allowed.**
  `FamilyAccessGuard`/`GoalAccessGuard` reject every mutating request
  (POST/PUT/PATCH/DELETE) from a `child` viewer by default, on every
  controller either guards — an `@AllowChildWrite()` decorator exists
  to opt a specific route back in, but nothing uses it yet.
- Global search (gap #35) will reuse these exact same filters once it
  exists — it doesn't yet, so there's nothing to enforce on today.

Covered by `server/test/family-privacy-enforcement.e2e-spec.ts`
(privacy-filtered reads across every module + a full child-mutation
403 sweep) and `server/test/family-dashboard-and-privacy.e2e-spec.ts`
(the dashboard aggregate, gap #29). Explicitly confirmed (2026-12-15,
added test — implementation was already correct, just under-tested):
an ADULT viewer under PRIVATE mode never sees another adult's actual
income/expense amounts anywhere they're surfaced — the incomes list
(another member's row present, `amount: null`/`amountHidden: true`),
the income detail route (same, not a 404), the expense detail route
(404 — dropped, not redacted), the dashboard aggregate (`kpis
.incomeHidden: true`, and the redacted row in `recentTransactions`
carries no real amount), and the members list (`monthly_income: null`/
`incomeHidden: true`). The exact per-resource rule,
mirrored from `client/src/mocks/family-privacy.ts` and now also from
`server/src/common/access-control/family-privacy.util.ts`:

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

Originally mocked in `src/mocks/family-privacy.ts`, applied via the
dev-only "view as" toggle (`src/mocks/family-role.ts`) standing in for
"the authenticated caller happens to be a non-admin member." The real
backend has no equivalent toggle — it resolves who's actually logged
in from the session every time, per above.

## 29. Family overview dashboard aggregate — DONE (2026-12-15)

`GET /families/:familyId/dashboard?month=` is live, matching the
contract below with one correction: `budgetHealth[].pace` is
`"on_pace" | "over_pace"` (underscore) — the real frontend type
(`client/src/features/family-dashboard/hooks.ts`) already used the
underscore form; this doc's inline snippet had a stale `"on pace" |
"over pace"` typo that was never what shipped. Everything is
privacy-filtered server-side per gap #28's rules, which this pass also
implemented as real enforcement (`src/common/access-control/family-
privacy.util.ts` + `FamilyAccessService.resolveViewer()`) rather than
leaving it mock-only — see gap #28's own entry for what's now covered
vs. still outstanding. `budgetHealth`'s `spent`/`percent` reflect the
TRUE total against each budget's scope (same semantics as the real
`GET .../budgets/:id/progress`), never the viewer-filtered expense
list — a shared budget's progress must stay accurate regardless of who's
looking. `daysLeft`/`pace` resolve a recurring budget's *current* cycle
(weekly/monthly/yearly) when it has no fixed `endDate`. See
`server/docs/frontend-changes.md` Phase 10.

The Phase 7 overview page intentionally does **not** compose its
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

## 30. "Invite to link account" has no real endpoint — DONE (2026-12-15)

`POST /families/:familyId/members/:id/invite` is live exactly as
specified: no body, `400` ("Add an email or phone number before
inviting.") if the member has neither `email` nor `phone` on file, also
`400` if the member already has an `account_id`, otherwise `{ message:
string }`. If the member has an email, a real invite email is sent
(`MailService.sendFamilyMemberInvite`) — same "no SMS provider exists"
caveat as the staff flow for a phone-only member. Built on the same
unified token flow staff invites use (gap #2) — see gap #34 for the
shared contract. See `server/docs/frontend-changes.md` Phase 11.

## 31. "Add every month" recurring-income reminder has no real endpoint — REMAINING

The Income add/edit dialog's "Add every month" checkbox is meant to create
a reminder, not an actual recurring transaction (income still gets entered
once per month, manually) — there's no documented backend support for
scheduling that reminder. Target: `POST /families/:familyId/incomes/:id/
recurring-reminder`, no body, `{ message: string }`. Mocked in
`src/mocks/handlers-family-income.ts`, acknowledged but not actually
scheduled (no notification infra to schedule it onto yet — see gap #8 for
the same "channel exists in the UI, not wired to real delivery" shape on
the business side).

## 32. `MarkBillPaidDto` is missing the mark-paid dialog's fields — DONE (2026-12-15)

`MarkBillPaidDto` now accepts `{ paidBy: string; amount?: number; date?:
string; method?: FamilyExpensePaymentMethod }` on `POST /families/
:familyId/bills/:id/mark-paid` — `amount`/`date` default to the bill's own
amount/today when omitted; `method` is `null` when omitted. One real
difference from the original draft: `method` is the existing
`FamilyExpensePaymentMethod` enum (`CASH`/`CARD`/`BANK_TRANSFER`/`ESEWA`/
`KHALTI`) rather than the lowercase `cash | esewa | khalti | bank | card`
strings this gap's draft assumed — reusing the enum the rest of the
family-expense surface already uses, rather than inventing a second,
differently-cased vocabulary for the same five payment methods.

Paying a bill now also creates a matching `FamilyExpense`
(`category`: the bill's `name` — `Bill` has no separate category column
of its own; `amount`/`date`/`memberId`/`paymentMethod` as above;
`isShared: true`, since a household bill is family-wide spending by
nature, not personal to whoever clicked "mark paid"). The recurring-bill
rollover (`dueDate` forward one cycle, `status` back to `PENDING`) was
already real before this pass — confirmed, not newly built.

**Bug found and fixed in the same change**: marking a bill paid never
actually persisted `paidBy` — `BillService.markAsPaid` mutated the
scalar `bill.paidBy` without updating the already-loaded `bill.payer`
relation, and TypeORM resolves a ManyToOne's FK column from the
relation over the scalar at save time (the exact same class of bug as
admin-backend-gaps.md gap #3's `AdminManagementService.changeRole`
fix). Every bill payment before this fix silently recorded no payer at
all. See `server/docs/frontend-changes.md`.

## 33. Billing: checkout/check-status responses are untyped, and payment history + scheduled downgrade have no endpoint at all — DONE (2026-12-16)

`POST /subscription/checkout` and `POST /subscription/payments/:id/check-
status` now have typed Swagger responses (`CheckoutResponseDto`,
`CheckStatusResponseDto` — already typed before this pass; unaffected by
this item).

All three previously-missing endpoints are now live on
`CheckoutController` (still mounted at singular `subscription`, the
self-service billing prefix — `subscriptions`/plural stays
platform-admin-only CRUD):

- `GET /subscription/payments` — paginated (`PaginationQueryDto`'s
  `page`/`limit`), newest first, scoped to the caller's own account only.
  `{ data: PaymentHistoryEntryDto[]; meta: { page, limit, total } }`,
  each entry `{ id, orderId, planId, planName, billingCycle, gateway,
  amount, status, failureReason: string | null, createdAt, completedAt:
  Date | null }` — matches the original draft shape exactly, except
  `billingCycle`/`gateway`/`status` are the real **uppercase** enum
  strings (`PaymentStatus`/`PaymentGateway`/`BillingCycle`), not the
  draft's assumed lowercase.
- `GET /subscription/payments/:id` — single entry, same
  `PaymentHistoryEntryDto` shape; `404` if the payment isn't the caller's
  own.
- `POST /subscription/downgrade` (body `{ planId, billingCycle }`,
  `ScheduleDowngradeDto`) — schedules a plan change for the current
  period's end without charging. Reuses the pre-existing
  `Subscription.pendingPlanId`/`pendingBillingCycle` columns and the
  natural-expiry application logic (`processExpiredSubscription`) that
  already existed for this purpose — this endpoint is just the first
  no-payment entry point into that mechanism. `400` if the target plan
  isn't cheaper than the current one. Response `{ message,
  scheduledDowngrade }` (`ScheduleDowngradeResponseDto`).
- `POST /subscription/downgrade/cancel` — undoes a scheduled downgrade;
  `400` if nothing is scheduled.
- `GET /subscription/me` now also returns `scheduledDowngrade: {
  planId, planType, planName, billingCycle, effectiveAt } | null`, so
  the billing page and the account-state banner can both read it without
  a second call.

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

Covered by `server/test/payment-history-and-downgrade.e2e-spec.ts`. See
`server/docs/frontend-changes.md`.

## 34. Family member invite should use the same token flow as staff invites — DONE (2026-12-15)

`GET /invite/:token`, `POST /invite/:token/accept`, and the new `POST
/invite/:token/decline` are all live on one unified `InviteController`
(`src/invite`), matching the contract below with two real differences
from the original draft:
- `state` is always present in `GET /invite/:token`'s `200` response —
  including `"invalid"` for a token that was never real and
  `"expired"`/`"accepted"`/`"declined"` for one that was. There's no
  more blanket `400` for "bad, expired, or already-used" the way gap
  #2's original draft had it; a `400` from `GET` simply never happens
  now. (`wrong-identity`/`already-member` are never states `GET`
  itself reports, below.)
- `wrong-identity` and `already-member` are only ever surfaced by
  `POST /invite/:token/accept` failing — `403` with `{ message, code:
  "WRONG_IDENTITY", invitedIdentity }` or `409` with `{ message, code:
  "ALREADY_MEMBER" }` respectively — not by `GET /invite/:token`
  itself, since resolving a token is public/anonymous and can't know
  who's asking. `invitedIdentity` therefore only ever appears in that
  `403` body, not in `GET`'s response (always `null` there).

`POST /invite/:token/accept`'s success response is `{ type,
workspaceId, workspaceName, role }` — not the full linked Staff/
FamilyMember row the old staff-only draft returned. The token itself
lives on whichever row it was issued for (`Staff.inviteTokenHash` /
`FamilyMember.inviteTokenHash`) and is never cleared on accept/decline
(only `status` changes) — a second `GET` on the same link correctly
reports `"accepted"`/`"declined"` instead of looking identical to an
unknown token. See `server/docs/frontend-changes.md` Phase 11 for the
full contract, including the breaking change to gap #2's original
staff-only `GET`/`POST accept` shapes.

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

`invitedIdentity` lets the accept page explain *why* a logged-in user
can't accept ("this invite is for someone@else.com") instead of a
generic 403 — now real, via the `403 WRONG_IDENTITY` body above.
Originally mocked in `src/mocks/handlers-invites.ts`, with
`handlers-staff.ts`/`handlers-family-members.ts`'s invite-creation
handlers returning the token as a mock-only `inviteUrl` field — the
real backend never does that (delivered only via email, gap #2/#30).

## 35. Global search has no endpoint — DONE (2026-12-16)

`GET /businesses/:businessId/search` and `GET /families/:familyId/search`
are both real now (`src/search`), `?q=<string>` (empty/missing `q`
returns `{ groups: [] }`), response `{ groups: { type, label, items: {
id, type, title, subtitle: string | null, href }[] }[] }` exactly as
drafted — a group with zero matches is dropped from the array entirely
rather than returned with an empty `items`.

Two real deviations from the original mock:

- **The `page`/`action` groups are NOT returned by either endpoint.**
  They're static UI nav/quick-action config (the same list the sidebar
  and ⌘K already have client-side), never stored anywhere a backend
  query could reach — building them server-side would mean duplicating
  the frontend's own route table into the API. The frontend should
  keep merging those two groups in client-side, same as before; this
  endpoint only supplies the real, data-backed groups.
- **Family search also returns `income` and `loan` groups**, beyond
  the mock's member/bill/goal three. Income and loan rows are at least
  as privacy-sensitive as bills (same `family-privacy.ts` rules), so
  leaving them searchable without any role filtering would have been a
  real gap, not just a missing feature — worth rendering if the
  frontend wants them, but safe to ignore if not (the groups simply
  won't appear for a query with no matches there).

Business groups: `product` (name/sku/barcode), `customer` (name/phone/
email), `invoice` (invoice number or customer name), `supplier` (name/
company/phone), `purchase` (matched **by supplier name only** — the
real `Purchase` entity has no purchase-number field the mock assumed;
titled by its supplier's name instead). Scoped by `BusinessAccessGuard`
only — no role distinction among staff, same as the product/customer/
invoice list endpoints themselves.

Family groups: `member` (name/relationship, visible to everyone — same
as every other family resource, members are never row-filtered),
`bill` (name — entirely absent for a child, via `visibleBills`),
`goal` (name/type — a child sees shared + their own only, via
`visibleSavingsGoals`), `income` (source — entirely absent for a
child, via `visibleIncomes`), `loan` (type/lender — entirely absent
for a child, via `visibleLoans`). These are the same shared `visible*`
filter functions every other family endpoint uses — but called
directly in `SearchService`, not via the generic
`@FamilyPrivacyResource`/`FamilyPrivacyInterceptor` mechanism gap #28
introduced, since that interceptor assumes one response = one resource
type, and a search response mixes five under one `groups` key.

`href` values use the same `/dashboard/b/:businessId/...` /
`/dashboard/f/:familyId/...` path shape the mock already encoded, so
results are directly clickable without the frontend reconstructing a
path per result type — if that route-shell convention ever changes,
`src/search/search.service.ts`'s `base` template needs updating too.

Matching is plain `ILIKE` (no `pg_trgm` extension/index added — not
needed for correctness at this data scale, and would require a new
migration; revisit only if search becomes a measured performance
problem). Covered by `server/test/global-search.e2e-spec.ts`, including
the child-viewer exclusion cases. See `server/docs/frontend-changes.md`.

## 36. `GET /auth/sessions` doesn't flag the caller's own session — DONE (2026-12-15)

`isCurrent` is now on every row (`src/auth/dto/account-session.dto.ts`),
set by comparing each session's id against the access token's own `sid`
claim (already embedded on every token, used elsewhere by
`AccountStatusGuard`) — no new lookup needed. `DELETE
/auth/sessions/:id` now `400`s with a message pointing at Logout if
`id` is the caller's own current session. See
`server/docs/frontend-changes.md` Phase 10.

No bulk "revoke all other sessions" endpoint was needed — the Security
page gets the same result by calling the existing single-revoke
endpoint once per non-current row.

## 37. No account-level security/activity-log endpoint — DONE (2026-12-16)

`GET /auth/security-events?page=&limit=&action=` is live on
`AuthController`, scoped server-side to the caller's own `actorId` (via
a new `AuditLogService.findSecurityEventsForAccount`, filtered to
`workspace_type IS NULL` so it never picks up a business/family's own
CREATE/UPDATE/DELETE rows, which share the same `actor_id` index).
Response exactly as drafted: `{ data: { id, action, ipAddress: string |
null, device: string | null, createdAt }[]; meta: { page, limit, total
} }`. `action` filters to one of `LOGIN` / `LOGIN_FAILED` /
`LOGIN_NEW_DEVICE` / `PASSWORD_CHANGE` / `PASSWORD_RESET` /
`SESSION_REVOKED` / `EMAIL_CHANGE` (`400` for anything outside that
set — e.g. the workspace-scoped `CREATE`/`DELETE` actions aren't valid
filters here).

One real behavior worth knowing for the UI: `LOGIN_FAILED` rows are
written with `actorId: null` (deliberately — a failed attempt shouldn't
let an audit-log reader learn which email exists), so a `LOGIN_FAILED`
row is never attributable to, or returned for, any specific account's
`GET /auth/security-events` — that action value exists in the filter
enum for forward-compatibility/documentation purposes but will never
actually appear in a real response today. Also: a user's very first
login ever counts as `LOGIN_NEW_DEVICE` as well as `LOGIN` (no prior
session to compare the device against), so a brand-new account's feed
starts with two rows, not one.

Covered by two new tests in
`server/test/account-sessions-and-security-events.e2e-spec.ts`. See
`server/docs/frontend-changes.md`.

## 38. No tenant self-service "delete account" endpoint — DONE (2026-12-16)

`POST /auth/delete-account` is real on `AuthController`, body `{ email:
string; password: string }` exactly as drafted — `400` if the email
doesn't match the caller's own account, `401` if the password is wrong.
Response `{ message: string }`.

Reuses the **exact same** soft-delete mechanics as
`AdminAccountsService.softDelete` — both now call a shared
`suspendOwnedWorkspacesAndNotify` util
(`server/src/common/utils/suspend-owned-workspaces.util.ts`), extracted
from the admin implementation so the two flows can never drift: a
30-day grace period (`ACCOUNT_PURGE_DAYS`, default 30, same job/config
the admin side already used), every business/family the account owns
suspended immediately with their other staff/family members notified,
and every one of the account's active sessions revoked right away. A
new `AuditAction.ACCOUNT_DELETED` row is written via
`TenantSecurityEventsService.recordAccountDeletion` (no notification —
by the time it would be shown, every session is revoked and the
account is locked out like a deleted one).

One real-world nuance worth knowing: `AccountStatusGuard` caches a
positive "still active" result for up to 30s per session
(`AccountStatusService`), and the request that performs the deletion
necessarily passes that check before the handler revokes the session —
so the deleting token can still make one more request (including a
second `delete-account` call, now correctly rejected with `400`
"Account is already deleted") within that same ~30s window. A fresh
login attempt on the deleted account is rejected immediately (`401`)
regardless, since login always re-checks the database directly.

Covered by `server/test/tenant-self-delete.e2e-spec.ts`. See
`server/docs/frontend-changes.md`.

## 39. `GET /businesses` / `GET /families` don't say what role the caller holds — DONE (2026-12-15)

`myRole` is real now, using Staff.role/FamilyMember.role directly (the
real role taxonomy, not an invented Owner/Manager/Member enum) —
`"OWNER"` for the owning account, else the caller's own staff role
string (e.g. `"MANAGER"`) or family member role (`"admin"`/`"adult"`/
`"child"`), mirroring `BusinessAccessGuard`/`FamilyAccessGuard`'s own
`request.businessRole`/`request.familyRole` convention exactly. The
**bigger real change**: both `GET /businesses` and `GET /families`
previously only ever returned workspaces the caller OWNS — a staff
member or family member had no way to see a workspace they belong to
in this list at all. Both now also include every workspace the
caller is an ACTIVE staff member / linked FamilyMember of.

`POST /businesses/:id/leave` and `POST /families/:id/leave` are real
— `204`, hard-removes the caller's own Staff/FamilyMember row (same
action an owner-initiated removal already did; this is just the
self-service trigger for it). The owner always gets `400` — there's
no transfer-ownership feature, so leaving isn't representable for
them. A family's `ADMIN`-role member additionally gets `400` if
they're the only one holding that role in the family — transfer it
to another member first. A child member CAN leave on their own
(explicitly exempted from the family workspace's default
child-write block).

**Follow-on fix needed on this same change**: `FamilyController`'s
`FeatureGuard` check (`FAMILY_MODULE`) was class-level, checked
against the CALLER's own plan when no `:familyId` is in the route —
harmless before, since a non-owner calling `GET /families` only ever
got their own (always-empty) owned list anyway. Once that list started
including memberships too, a member with no subscription of their own
was wrongly 403'd calling it. Fixed by moving the feature check to only
the owner-only routes (create/findOne/update/remove); `findAll`/`leave`
no longer require it. See `server/docs/frontend-changes.md`.
