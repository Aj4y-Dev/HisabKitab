# Frontend changes needed

Running list of every backend API change the frontend needs to know about, from the audit-remediation work onward. Updated at the end of every phase — newest phase at the top.

## Phase 24 (backend-gaps.md remediation, final group item 3 — full Swagger response typing)

**`client/src/api/manual-types.ts` can be deleted once the client
regenerates** — every tenant route now has a real, typed Swagger
response (gap #10), and `Business`/`Family`'s nullable string fields
are now typed `nullable: true` instead of forcing a `""` workaround
for `null` (gap #11). See `client/docs/backend-gaps.md` #10/#11 for
the full list of touched routes/fields — nothing here changes response
*shapes*, only their documented types, except:

- Several `void`-returning POST/DELETE routes (`suppliers/:id/
  adjustment`, the customer purchase/credit-purchase/payment trio,
  `staff/:staffId/permissions/:id` delete, `families/:familyId/
  members/:id` delete) now correctly respond `204` instead of an
  undocumented `200`/`201` with an empty body — if any client code
  checks the exact status code on these (rather than just
  success/failure), it needs updating to expect `204`.
- `GET /businesses` and `GET /families` now have a real documented
  response type (`BusinessWithMyRoleDto`/`FamilyWithMyRoleDto` —
  the entity's own fields plus `myRole`) instead of an untyped list.

## Phase 23 (backend-gaps.md remediation, final group item 2 — reports aggregate endpoints)

New `GET` routes, one per Reports-page tab, replacing the single mock
aggregate (`GET businesses/:businessId/reports?from=&to=`):

- `businesses/:businessId/reports/sales-summary?from=&to=&groupBy=day|week|month`
- `businesses/:businessId/reports/product-performance?from=&to=`
- `businesses/:businessId/reports/profit-estimate?from=&to=` — **OWNER/ADMIN only**, unlike every other report here (margin-sensitive, same restriction as the existing product-costs report)
- `businesses/:businessId/reports/receivables-aging` — aged from invoice **creation date**, not a due date (the real `Invoice` entity has none)
- `businesses/:businessId/reports/payables-by-supplier`
- `businesses/:businessId/reports/expenses-by-category?from=&to=`
- `families/:familyId/reports/monthly-summary?from=&to=`
- `families/:familyId/reports/income?from=&to=` — `{ bySource, byMember }`
- `families/:familyId/reports/expenses-by-category?from=&to=`
- `families/:familyId/reports/budget-vs-actual`
- `families/:familyId/reports/debt-overview`

All gated by `reports_enabled` (same `FeatureKey.REPORTS` flag);
business routes also need `reports:view`; family routes also need
`family_module_enabled`. Every family report follows the same
privacy rules as the rest of the family workspace — a child gets
empty/zero results on all five, an adult's numbers can differ from an
admin's (see backend-gaps.md #24 for exactly how, especially the
`monthly-summary` income figure under `PRIVATE` privacy mode).

No single combined aggregate exists — the Reports page needs one
fetch per tab now instead of one fetch for everything.

## Phase 22 (backend-gaps.md remediation, final group item 1 — staff permission editing)

**`PUT /staff/:staffId/permissions`** and **`POST /staff/:staffId/
permissions/reset-to-role-defaults`** — new, both **OWNER-only**
(a deliberate deviation from the original ask of "owner or a
`staff:manage` grant" — see `client/docs/backend-gaps.md` #25 for the
privilege-escalation reasoning; there's no `staff:manage` action in
the real catalog either, just `staff:edit`, which is exactly the
permission that can't safely be allowed to edit permissions).

`PUT` takes the staff member's **full** grant list — anything omitted
ends up ungranted, `400` on any resource:action pair the catalog
doesn't recognize. `POST .../reset-to-role-defaults` replaces the
whole set with the preset for the member's current `role` string,
`400` if the role has no known preset. Both take effect immediately
(no caching anywhere in this system) and write an audit log entry
with a before/after snapshot of the granted set.

One thing to reconcile with the client's own `role-presets.ts`: the
server's presets only grant resource:action pairs that exist in the
real `PERMISSION_CATALOG` — `expenses`/`settings` resources and
`invoices:edit_price`/`invoices:cancel`/`khata:adjust`/
`suppliers:adjust` actions the client file references don't exist on
the backend yet, so a role preset applied server-side will look
"smaller" than the client mock's version of the same role until the
catalog itself grows those.

## Phase 21 (backend-gaps.md remediation, priority group 2 item 6 — global search)

**`GET /businesses/:businessId/search`** and **`GET /families/
:familyId/search`** — new, `?q=`, `{ groups: [] }` for an empty/missing
`q`, else `{ groups: { type, label, items: { id, type, title,
subtitle, href }[] }[] }` with empty groups dropped from the array.

Two things the client-side command palette needs to account for:

1. **No `page`/`action` groups** — keep building those from the
   existing nav/quick-action config client-side and merge them
   alongside this endpoint's groups, exactly as before.
2. **Family search also returns `income` and `loan` groups** that the
   original mock didn't have. Render them if useful, or filter them
   out client-side if not — they're privacy-filtered the same as
   every other family resource either way (entirely absent from the
   response for a child viewer).

Business groups: `product`, `customer`, `invoice`, `supplier`,
`purchase` (titled by **supplier name**, not a purchase number — the
real `Purchase` entity has none). Family groups: `member`, `bill`,
`goal`, `income`, `loan`.

## Phase 20 (backend-gaps.md remediation, priority group 2 item 5 — tenant self-delete)

**`POST /auth/delete-account`** — new, body `{ email, password }`.
`400` if the email doesn't match the caller's own account, `401` if
the password is wrong, else `201` with `{ message }`. Starts the same
30-day grace period as the admin-triggered delete: every business/
family the account owns is suspended immediately (their other staff/
family members get a notification), every one of the account's
sessions is revoked right away, and the account itself is locked out
exactly like a non-existent one.

One nuance for the Settings > Security "delete my account" flow: the
token making this very call can still be used for one more request
within ~30 seconds afterward (an existing, documented
`AccountStatusGuard` caching behavior, not specific to this endpoint)
— if the UI retries the delete call for any reason in that window, it
gets `400` ("Account is already deleted"), not a second success. Treat
that as "already done," not an error to surface. A fresh login attempt
right after is rejected immediately with `401` either way.

## Phase 19 (backend-gaps.md remediation, priority group 2 item 4 — account security events)

**`GET /auth/security-events`** — new, paginated (`page`/`limit`),
optional `action` filter (one of `LOGIN` / `LOGIN_FAILED` /
`LOGIN_NEW_DEVICE` / `PASSWORD_CHANGE` / `PASSWORD_RESET` /
`SESSION_REVOKED` / `EMAIL_CHANGE` — `400` for anything else). Own
account only. `{ data: { id, action, ipAddress: string | null, device:
string | null, createdAt }[]; meta: { page, limit, total } }`.

Two things to know when wiring the Settings > Activity Log page:
`LOGIN_FAILED` rows are written with no `actorId` (privacy — a failed
attempt never records which account was targeted), so they'll never
appear in any account's own feed despite being a valid filter value. And
a brand-new account's very first login writes both `LOGIN` and
`LOGIN_NEW_DEVICE` (nothing to compare the device against yet) — don't
treat that as a bug if a fresh test account's feed has two rows for one
login.

## Phase 18 (backend-gaps.md remediation, priority group 2 item 3 — payment history + scheduled downgrade)

Three new endpoints on `CheckoutController` (mounted at singular
`subscription` — self-service billing, no payment required for these
three):

- **`GET /subscription/payments`** — paginated (`page`/`limit` query),
  newest first, caller's own payments only. `{ data:
  PaymentHistoryEntryDto[]; meta: { page, limit, total } }`. Each entry:
  `{ id, orderId, planId, planName, billingCycle, gateway, amount,
  status, failureReason: string | null, createdAt, completedAt: string |
  null }` — `billingCycle`/`gateway`/`status` are the real **uppercase**
  enum strings (e.g. `"COMPLETED"`, `"MONTHLY"`, `"ESEWA"`), not
  lowercase as the original gap draft assumed.
- **`GET /subscription/payments/:id`** — single entry, same shape;
  `404` if the payment isn't the caller's own.
- **`POST /subscription/downgrade`** (body `{ planId, billingCycle }`)
  — schedules a plan change for the current period's end without
  charging immediately. `400` if the target plan isn't cheaper than the
  current one. Response `{ message, scheduledDowngrade: { planId,
  planType, planName, billingCycle, effectiveAt } }`.
- **`POST /subscription/downgrade/cancel`** — undoes a scheduled
  downgrade. `400` if nothing is scheduled.
- **`GET /subscription/me`** now also returns `scheduledDowngrade: {
  planId, planType, planName, billingCycle, effectiveAt } | null` so
  the billing page/account-state banner can read it in the same call.

Reuses the pre-existing `Subscription.pendingPlanId`/
`pendingBillingCycle` mechanism and natural-expiry application logic —
no new scheduling infrastructure, just the first no-payment entry point
into it. Covered by
`test/payment-history-and-downgrade.e2e-spec.ts`.

## Phase 17 (backend-gaps.md remediation, priority group 2 item 2 — myRole + leave workspace)

**`GET /businesses`** and **`GET /families`** — **breaking in one real
sense**: both now also return workspaces the caller is a non-owner
member of, not just ones they own. Every row (owned or not) gains
`myRole: string` — `"OWNER"` for the owner, else the caller's own
`Staff.role` (business) or `FamilyMember.role` (family —
`"admin"`/`"adult"`/`"child"`) exactly as stored, not a normalized
Owner/Manager/Member enum. If the frontend was assuming "everything
in this list is mine to fully manage," that assumption no longer
holds — check `myRole` before showing owner-only actions (e.g. delete
the business/family, change settings) on a non-owned row.

**`POST /businesses/:id/leave`** and **`POST /families/:id/leave`** —
new, `204` on success, bodyless. `400` for the owner (no
transfer-ownership feature exists — delete the workspace instead), and
for a family's `ADMIN`-role member if they're the only one holding
that role (`400`, asking them to transfer it to another member
first). `403` if the caller has no relationship to the workspace at
all. A child family member can leave their own membership (one of the
very few mutations a child viewer is allowed to make).

## Phase 16 (systemic audit — TypeORM relation-vs-scalar FK bug, four more real fixes)

No contract/response-shape changes — bug fixes only, same shape as
Phase 14/15's admin-role-change and bill-paidBy fixes. Following up on
those two, a full audit of the codebase for the same pattern (load an
entity with a relation, reassign only the scalar FK, save — TypeORM
persists the stale relation's value instead) found four more real,
previously-silent cases:

- **`PATCH /families/:familyId/budgets/:id`** — reassigning `memberId`
  never persisted.
- **`PATCH /families/:familyId/loans/:id`** — same, for `memberId`.
- **`PATCH /families/:familyId/expenses/:id`** — same, for `memberId`.
- **`PATCH /families/:familyId/savings-goals/:id`** — same, for
  `ownerId`.
- **`PATCH /subscriptions/upgrade`** (platform-admin-only) — same, for
  `planId`. The core tenant upgrade path (`activateFromPayment`, driven
  by a verified payment webhook) was already safe and unaffected.

All five now persist correctly. Covered by
`test/typeorm-relation-fk-regression.e2e-spec.ts`, which re-reads each
row directly from the database (not the HTTP response) after the
PATCH — the whole reason these went unnoticed is that the response
body always looked right. See `docs/backend-overview.md`'s new
"Changing a relation" coding convention, and the new
`local/no-stale-relation-fk` ESLint rule (warn-level, heuristic —
flags the shape for review, not a guaranteed bug).

## Phase 15 (backend-gaps.md remediation, priority group 2 item 7 — VAT toggle + mark-paid dialog fields, and a real bug fix)

**`POST /businesses`, `PATCH /businesses/:id`, `GET /businesses`/`:id`**
— gain `vatRegistered: boolean` (new column, defaults `false`). Not
inferred from `vatNumber` being set — an explicit toggle, per gap #26.

**`POST /families/:familyId/bills/:id/mark-paid`** — body gains
`amount?: number`, `date?: string`, `method?: FamilyExpensePaymentMethod`
("CASH" | "CARD" | "BANK_TRANSFER" | "ESEWA" | "KHALTI" — note: **not**
the lowercase `cash | esewa | khalti | bank | card` gap #32's draft
assumed; this reuses the existing family-expense payment-method enum).
All three optional — `amount` defaults to the bill's own amount, `date`
to today, `method` to `null`. Paying a bill now also creates a matching
`FamilyExpense` row (`isShared: true`, `category` = the bill's `name`)
as a side effect — no new response field, just a new row that'll show
up in the family's expense list/dashboard immediately.

**Bug fix, not a contract change — but important, same shape as Phase
14's admin one**: `POST /families/:familyId/bills/:id/mark-paid`
previously never actually recorded who paid — `paidBy` silently stayed
`null` in the database on every bill payment ever made, regardless of
what was sent. The response always looked right only because the
field being echoed was never re-read from what was actually
persisted. Fixed; `paidBy` now genuinely persists.

**No contract change, confirmation only**: supplier ledger (gap #4),
the flat stock-transactions endpoint (gap #5), and `invoiceNumberPrefix`/
`defaultTaxRate` (gap #7) were already real from an earlier phase —
re-verified against the live code and test suite in this pass, nothing
changed. Family privacy enforcement (gap #28) was also re-verified for
an ADULT viewer specifically (not just the existing child-viewer
coverage) across every surface that shows income/expense amounts —
already correct, now has explicit test coverage proving it.

## Phase 14 (admin-backend-gaps.md gap #3 follow-up — generic audit before/after, and a real bug fix)

**Bug fix, not a contract change — but important**: `PATCH
/admin/v1/admins/:id/role` previously returned `200` with the
*requested* new role in the body while silently never persisting it —
the admin's role in the database never actually changed. If anything
on the admin panel cached or trusted that response body as proof the
change took effect (rather than re-fetching), it was wrong. It now
genuinely persists. No response shape change.

**No other response shapes changed.** `admin_audit_logs.before`/`after`
is now populated for every admin mutation (previously only accounts),
via a new `@AdminAuditTarget()` decorator the backend applies per
route — purely a backend/audit-log concern, nothing for the frontend
to read differently.

## Phase 13 (admin-backend-gaps.md remediation, after priority group 2 — admin panel gaps 1-5)

Closes all five gaps in `client/docs/admin-backend-gaps.md` as it stood
before this phase. Admin password recovery remains intentionally
unsupported (see `docs/admin-overview.md`) — not a gap.

**`GET /admin/v1/auth/me`** — response gains `permissions: string[]`,
the admin's effective `"resource:action"` grants (e.g. `["accounts:list",
"accounts:suspend", ...]`). SUPER_ADMIN reports a single `"*:*"` entry,
not every permission enumerated — a consumer must treat `"*:*"` as
"allow everything," same as `AdminPermissionGuard` does.
`src/features/admin-permissions/matrix.ts`'s hand-maintained mirror can
now be replaced by reading this field once a generated client exists for
the admin API; it's kept for now as the mock layer's own source of truth.

**`GET /admin/v1/auth/sessions`** and **`DELETE
/admin/v1/auth/sessions/:id`** — new, mirror the tenant
`GET/DELETE /auth/sessions` contract exactly: `{ id, device, ipAddress,
lastActiveAt, createdAt, isCurrent }[]`, and revoking the session making
the request itself is a 400 (use `POST /admin/v1/auth/logout` instead).
No admin "My Account" page exists yet to consume this — backend-only so
far.

**Admin audit log `before`/`after`** — `AdminAccountsService`'s
suspend/reactivate/soft-delete/restore now populate both. **Breaking in
one narrow sense**: `before`/`after` are no longer always `{before:
null, after: <full response body>}` for these four actions — `after` is
now a small `{ id, status, suspendedReason, deletedReason }` snapshot
(`status` is `active`/`suspended`/`deleted`, matching the accounts
`?status=` filter values), not the full row the HTTP response itself
still returns. The HTTP response shape of suspend/reactivate/soft-delete/
restore is **unchanged** — only what lands in `admin_audit_logs` for
those four actions changed shape. Every other admin mutation (subscriptions,
plans, workspaces, admin-management, payments) is unchanged: still
`before: null`, `after: <raw response body>`.

**`GET /api/admin/docs-json`** (explorer at `/api/admin/docs`) — new,
additive second Swagger document scoped to only the admin-* modules.
`GET /api/docs-json` is unchanged.

**CORS** — new `ADMIN_FRONTEND_URL` env var (defaults to `FRONTEND_URL`)
is now also an allowed origin, and `PATCH` was added to the allowed
methods list (previously missing — a cross-origin `PATCH`, e.g. plan
update or admin role change, failed preflight even for the tenant API).
No frontend code change needed unless the admin panel is ever deployed to
a different origin than the tenant app, in which case set
`ADMIN_FRONTEND_URL` on the server to that origin.

## Phase 12 (backend-gaps.md remediation, priority group 2 item 2 — unified invite flow)

Closes gaps #30 and #34. **Breaking change** to gap #2's original
staff-only invite contract — the frontend's `/invite/[token]` page
needs updating to the shapes below, not just the new routes.

**`GET /invite/:token`** — now returns `{ token, type: "staff" |
"family_member", state, workspaceId, workspaceName, inviterName,
role, invitedIdentity, expiresAt }` for literally any token, `200`
every time:
- `state` is one of `"pending" | "expired" | "accepted" | "declined" |
  "invalid"`. `"invalid"` replaces the old blanket `400` for a
  made-up/garbage token — there is no longer any `400` from this
  route at all.
- A second resolve of an already-accepted or already-declined link no
  longer looks identical to an unknown one — it correctly reports
  `state: "accepted"` / `"declined"`.
- `invitedIdentity` is always `null` from this route (see accept,
  below) — `workspaceId`/`workspaceName` are `businessId`/business
  name for `type: "staff"`, `familyId`/family name for
  `type: "family_member"`.

**`POST /invite/:token/accept`** (still requires auth) — success
response is now `{ type, workspaceId, workspaceName, role }`, **not**
the full Staff/FamilyMember row the old draft returned (no `id`,
`accountId`, `status` fields anymore — use `workspaceId` to know which
business/family to land the user in). New failure modes:
- `403 { message, code: "WRONG_IDENTITY", invitedIdentity }` — the
  invite names an email/phone that doesn't match the authenticated
  caller's own account. Show `invitedIdentity` in the explanation.
- `409 { message, code: "ALREADY_MEMBER" }` — the caller already has a
  separate membership in this exact business/family.
- `400` — invalid, expired, already accepted, or already declined
  (message varies per case, no stable `code` for these four).

**`POST /invite/:token/decline`** — new, no auth required, `201 {
message }` on success, `400` for the same four non-pending reasons
accept rejects on.

**`POST /families/:familyId/members/:id/invite`** (gap #30) — new,
body-less, `{ message: string }`. `400` if the member has neither
email nor phone on file, or already has a linked account. Uses the
exact same token/state machine as staff invites above — the
`/invite/[token]` page's existing `type` handling for `"family_member"`
needs no further change beyond the `GET`/`accept`/`decline` shape
updates already listed.

## Phase 11 (backend-gaps.md remediation, priority group 2 item 1 — family privacy enforcement)

Closes gap #28 for real: every family sub-resource endpoint now
privacy-filters its response server-side, not just the dashboard
aggregate (gap #29, Phase 10).

**No new routes, but response bodies now change shape for a non-admin viewer:**
- `GET /families/:familyId/incomes` (list) — a `child` viewer now gets
  `[]` instead of every row. An `adult` viewer still gets every row,
  but another member's `amount` is `null` with `amountHidden: true`
  added when the family's `privacyMode` is `PRIVATE`.
- `GET .../incomes/summary` — same redaction applied to each member's
  aggregate `total` (`total: null`, new `totalHidden: true` field)
  instead of just the row-level amount.
- `GET .../expenses`, `.../budgets`, `.../loans` (list) — a `child`
  gets `[]`; an `adult` only gets shared items (`isShared`, or no
  `memberId`) plus their own — another member's personal item is
  dropped from the array entirely, not flagged.
- `GET .../expenses/summary` — category totals are now computed only
  from the rows the caller could already see in the list endpoint,
  not every expense in the family.
- `GET .../bills`, `.../allowances` (list) — `[]` for a child except
  allowances, where a child instead gets only their own allowance row
  (everyone else still gets the full list either way).
- `GET .../savings-goals` (list) — a child gets shared goals + their
  own only, same as the dashboard's `sharedGoals`/`ownGoals` split.
- `GET .../savings-goals/:id` — its embedded `contributions` array is
  `[]` for a child even on a shared goal they can otherwise see in
  full.
- `GET /goals/:goalId/contributions` — `[]` for a child.
- `GET .../members` — never drops a row, but `monthly_income` is
  `null` with a new `incomeHidden: true` field for another member
  under `PRIVATE`.
- **Any detail endpoint above (`GET .../:id`, `.../:id/progress`) now
  404s** instead of 403ing or returning data, if the specific row/id
  isn't one this viewer is allowed to see at all (e.g. a child
  requesting another member's personal savings goal by id, or an
  adult requesting another member's budget progress).
- **Every mutating request (POST/PUT/PATCH/DELETE) on any of the
  above, plus `families/:familyId/members` and
  `goals/:goalId/contributions`, now 403s for a `child` viewer.** No
  exceptions currently exist (nothing is on the `@AllowChildWrite()`
  allowlist).

Not done in this pass: global search (gap #35) doesn't exist yet, so
there's nothing to apply this to — it'll reuse the same filters once
built.

## Post-Phase-10 fixes (pagination contract bug + test reliability)

**`GET /businesses/:businessId/audit-logs` and `GET /families/:familyId/audit-logs` — pagination envelope fixed (breaking, but matches what was always documented)**
- These two routes were actually returning `{ data, total, page, limit }` (flat) — never the standard `{ data, meta: { page, limit, total } }` envelope every other paginated list endpoint uses, which is also what `client/src/api/manual-types.ts`'s `PaginatedAuditLog` already assumed. If anything in the frontend was reading `res.total`/`res.page`/`res.limit` directly off this response, it was silently getting `undefined` — switch to `res.meta.total` etc.

**Internal-only, no contract impact:**
- The global `ValidationPipe` (whitelist/forbidNonWhitelisted/transform/enableImplicitConversion) is now registered via an `APP_PIPE` provider in `AppModule` itself, not just imperatively in `main.ts`'s `bootstrap()`. Production behavior is unchanged (main.ts already applied it); this only affects how the app boots in tests. Root-caused a real bug: `GET /businesses/:businessId/products` (and any other list endpoint) 500'd with "Provided skip value is not a number" when called with **no** query params at all, because pagination defaults (`page=1`, `limit=20`) were never applied without this pipe active.

## Phase 10 (backend-gaps.md remediation, priority group 1 — integration blockers)

Closes the remaining priority-1 integration blockers: confirms #23 was
already real, adds #29 (family dashboard aggregate) and the real
server-side start of #28 (family privacy enforcement), and adds #36
(`isCurrent` on sessions). Everything else in that priority group
(#19–22, #13, #3, #1, #17) was already done per Phase 9 — see
`client/docs/backend-gaps.md` for the full per-gap status table.

**Purchase line items (#23) — confirmed already real, no code change**
- `CreatePurchaseDto.items` (`{productId, quantity, unitCost}[]`,
  `ArrayMinSize(1)`) already existed; `PurchaseService.create()` already
  builds the `PurchaseItem` rows, computes totals, writes stock, and
  records the initial supplier-ledger entry in one transaction. The gap
  doc was stale — corrected, not re-implemented.

**Family dashboard aggregate (#29)**
- New: `GET /families/:familyId/dashboard?month=` (`"YYYY-MM"`, AD,
  defaults to the current month). Matches the gap's contract exactly,
  with one correction: `budgetHealth[].pace` is `"on_pace" | "over_pace"`
  (underscore) — the doc's inline snippet had a stale typo; the real
  frontend type already used the underscore form.
- A child viewer (`FamilyMember.role === "child"`) gets the smaller
  `{ viewerRole: "child", allowance, ownGoals, sharedGoals }` shape —
  never the full admin/adult shape with fields blanked out.
- `budgetHealth[].spent`/`percent` reflect the TRUE total against each
  budget's scope (same semantics as the existing `GET
  .../budgets/:id/progress`) regardless of viewer — a shared budget's
  progress must stay accurate no matter who's looking. Only
  `daysLeft`/`pace` resolve a recurring budget's current cycle when it
  has no fixed `endDate`; this doesn't change `spent`'s query at all.
- `budgetHealth` (and the KPIs it rolls up into) always use whichever
  budgets the caller's `Viewer` can see (see #28) — an adult-role
  caller's `budgetRemaining`/`budgetLimitTotal` can legitimately differ
  from the admin's if a budget is scoped to a different member.

**Family privacy enforcement (#28) — started, not finished**
- `FamilyMember.role` is now a real enum (`FamilyMemberRole`: `admin` |
  `adult` | `child`), validated on create/update (previously free text,
  unvalidated).
- New: `FamilyAccessService.resolveViewer(familyId, userId)` — resolves
  `{ role, memberId }` server-side from the caller's own session,
  mirroring `assertAccess()`'s existing membership check. Never trust a
  role from a request param.
- New: `src/common/access-control/family-privacy.util.ts` — the real
  implementation of `client/src/mocks/family-privacy.ts`'s
  `visibleIncomes`/`visibleExpenses`/`visibleBudgets`/`visibleBills`/
  `visibleLoans`/`visibleSavingsGoals`/`visibleAllowances`/
  `visibleMembers` filters.
- Only the new family dashboard endpoint runs its data through these
  filters so far. `family-income`, `family-expense`, `budgets`, `bills`,
  `loans`, `savings-goals`, `allowances`, and the members list
  endpoints still return everything to every member regardless of
  role — that's the rest of this gap, left for the next pass.

**Account sessions (#36)**
- `GET /auth/sessions` rows now include `isCurrent: boolean` — true for
  the session the request itself is using (compared against the access
  token's own `sid` claim, already minted on every token — no new
  lookup).
- `DELETE /auth/sessions/:id` now `400`s ("use Logout instead") if `id`
  is the caller's own current session, instead of silently revoking the
  very session making the request.

## Phase 9 (backend-gaps.md remediation — POS core, permissions, catalog/invite/ledger gaps)

Closes most of `client/docs/backend-gaps.md` (#1–#7, #13, #16, #17, #19–#22; see that file for the per-gap DONE markers and any contract differences). Nothing here is a breaking change to what already existed — every item below is new surface area, except the invoice/khata changes which add fields/behavior to existing responses.

**Invoices (#19, #20, #21, #22)**
- `POST /businesses/:businessId/invoices` already had `items`/server-computed pricing/stock-deduction/khata-write-in-one-transaction — the gap doc was stale on this. What's new: every `Invoice` now has `amountPaid` (number) and a non-persisted `due` (`total - amountPaid`) on every response. Non-credit invoices (CASH/BANK_TRANSFER/CARD/ESEWA/KHALTI) are created already `PAID` with `amountPaid = total`; `CREDIT` invoices are created `ISSUED` with `amountPaid = 0`.
- `POST .../khata/payment`'s `referenceId`, when it resolves to an invoice id on the same business, now also applies the payment to that invoice (`amountPaid` += amount, status recomputed `ISSUED`/`PARTIALLY_PAID` → `PARTIALLY_PAID` or `PAID`), atomically with the khata entry. `400` if the invoice is `CANCELLED`/`DRAFT`/already `PAID`, or the amount exceeds what's due.
- Invoice cancellation side effects (stock restock + khata reversal) were already implemented exactly as the gap's proposed contract — now documented in Swagger, nothing changed behaviorally.
- Not implemented (out of scope for this pass): `unitPrice` override, `status: DRAFT` on create, `cashReceivedNow`.

**Dashboard aggregate (#13)**
- New: `GET /businesses/:businessId/dashboard?from=&to=&trendDays=`. Matches the gap's contract shape (`range`, `sales`, `cashVsCredit`, `receivables`, `payables`, `salesTrend`, `needsAttention`, `recentInvoices`, `topProducts`) exactly, including the "trend is always `trendDays` long regardless of from/to" and "receivables/payables are current snapshots" rules. `trendDays` only accepts `7` or `30`. `400` if `from` is after `to`. Gated by `reports:view` (see Permissions below) — a non-owner staff member without that permission gets `403`, which is the server-side backing for gap #3's "hide revenue KPIs for a non-owner" UI behavior.

**Permission enforcement + catalog (#3)**
- `GET /permissions/catalog` (public, no auth) — matches the gap's contract exactly: `{ resources: [{ key, label, actions: [{key,label}] }] }`. Resources covered: `products`, `categories`, `customers`, `suppliers`, `invoices`, `purchases`, `stock`, `khata`, `staff`, `reports`.
- `GET /me/permissions?businessId=<id>` — matches the gap's contract: `Record<resourceKey, actionKey[]>`. The business OWNER always gets every resource:action in the catalog; a staff member gets exactly their granted `Permission` rows.
- **Enforcement is real now** (previously the `Permission` data model existed but no guard ever checked it): every mutation and list/detail read across products/categories/customers/suppliers/invoices/purchases/stock-transactions/khata-entries/staff is gated by the matching `resource:action`. A staff member with no granted permissions can do *nothing* on these routes but gets a normal `403`, not a confusing partial failure. The OWNER is never blocked. Managing `Permission` rows themselves (`staff/:staffId/permissions/*`) is OWNER-only — a staff member can't grant themselves access.
- Practical effect for the UI: the mock's "staff-view scenario returns a reduced set (no `reports.view`)" is now real server behavior, not something to simulate.

**Product delete history check (#16)**
- `DELETE /businesses/:businessId/products/:id` now returns `409` (not a raw DB error or silent delete) if the product has any stock transaction, invoice item, or purchase item referencing it. Message: "deactivate it instead."
- Every product response (list and detail) now includes `hasHistory: boolean`, computed the same way — show "Delete" only when `false`, same as the mock did.

**Subscription features (#17)**
- `GET /subscription/me` now includes `features: { family_module_enabled, reports_enabled, export_enabled }` (booleans) for the account's effective plan, alongside the existing `plan`/`status`/`usage`.

**Plans catalog (#1)**
- New: `GET /plans` (public, no auth). Active plans only, cheapest-first. Shape matches the gap's contract: `{ id, name, slug, priceMonthly, priceYearly, entitlements: { maxBusinesses, maxStaffPerBusiness, maxProductsPerBusiness, maxInvoicesPerMonth }, features: string[] }` — `-1` for unlimited. `slug` is the real `PlanType` value (`free`/`basic`/`pro`/`enterprise`), not a marketing name. `isPopular` is always absent (no such column exists yet).

**Staff invite flow (#2)**
- New: `POST /businesses/:businessId/staff/invite` — body `{ email?, phone?, role }` (one required). Creates an `INVITED` staff record and, if `email` was given, sends an accept-link email. Returns `{ id, status: 'pending', invitedAt }`. Phone-only invites are recorded but not actually delivered anywhere — no SMS provider exists in this codebase yet.
- New: `GET /invite/:token` (public) — `{ businessName, role, inviterName, expiresAt }`. Same generic `400 "Invalid or expired invite link"` for a bad, expired, or already-used token.
- New: `POST /invite/:token/accept` (requires an authenticated tenant session — log in/register first through the existing flows, then call this) — links the caller's account to the invite's staff record and returns the now-`ACTIVE` membership. `409` if that staff record is already linked to an account.
- New: `POST /businesses/:businessId/staff/:id/invite/resend` — regenerates the token and re-sends. `400` once already accepted, or if there's no email on file.
- Staff list "revoke" action needs no new endpoint — the existing `DELETE /businesses/:businessId/staff/:id` already removes a pending invite.

**Supplier ledger (#4)**
- New: `GET /businesses/:businessId/suppliers/:supplierId/ledger` — paginated, same shape as the customer khata ledger: `{ id, date, type: 'purchase'|'payment'|'adjustment', reference, debit, credit, runningBalance }`. Note: the gap's draft only listed `purchase`/`payment` before `adjustment` (manual corrections) existed on this ledger too. `reference` is always a fallback string (the linked purchase id, truncated, or `"Adjustment"`) — there's no human-readable purchase number anywhere in the schema yet (`Purchase` has no `purchaseNumber` field, unlike `Invoice.invoiceNumber`).

**Flat stock transactions (#5)**
- New: `GET /businesses/:businessId/stock-transactions` — paginated, filterable by `productId`, `type`, `performedBy`, `from`, `to`. Shape matches the gap's contract (`productName`, signed `quantity`, `prevStock`, `newStock`, etc.) with one difference: `reference` is always `null` (no structured invoice/purchase reference id exists on this table, only a free-text `reason` that may embed one as text, e.g. `"Invoice INV-000012"`); `performedBy` can be `null` in practice (SALE/RETURN transactions, written from the invoice flow, never set it).

**Family member without an account (#6)**
- `POST /families/:familyId/members`'s `account_id` is now optional. Omitting it creates a "tracked only" member (`account_id: null`) — no claim/invite flow to attach an account later exists yet; that's a future gap.

**Business settings fields (#7)**
- `Business` (create/update/read) now has `invoiceNumberPrefix` (string, e.g. `"KTM-2026-"`) and `defaultTaxRate` (number, 0–100). `invoiceNumberPrefix` replaces the hardcoded `INV-` prefix for that business's invoice numbers once set. `defaultTaxRate` is used as the fallback `taxRate` for a new product that doesn't specify its own (not applied invoice-by-invoice — tax is still always computed per-line from each product's own `taxRate`). `vatNumber`/`panNumber` already existed before this pass; the gap doc was stale about that too.

**Customer last activity (#20, second half)**
- Every `Customer` response (list and detail) now includes `lastActivityAt: string | null` — the most recent of that customer's invoices or khata entries, computed by query, not stored.

**Not done in this pass** (left for a follow-up): #10/#11 (Swagger response-type/nullable-field polish), #14/#15/#18/#23 (no backend change requested per the gap doc itself), "response DTOs to remove circular schemas" (broader refactor, not started).

## Phase 8 (admin management)

Admin-only, under `/api/admin/v1`. Everything here except `accept-invite` requires a SUPER_ADMIN bearer token — no other seeded role holds any `admins:*` permission.

- **`GET /admins`** (`admins:list`) — paginated (`page`/`limit`/`search` on email+fullName/`from`/`to`), plus `status` (`active`|`inactive`) and `roleId` filters. Each row: `{ id, email, fullName, roleId, roleName, mfaEnabled, isActive, lastLoginAt, inviteAccepted }` — `inviteAccepted: false` means they were invited but haven't set a password yet (the only case `resendInvite` is for).
- **`POST /admins/invite`** (`admins:invite`, body `{ email, fullName, roleId }`) — creates the admin with no password and emails them a single-use, 24h accept-invite link. `400` if the email is already in use or the role doesn't exist. Response is the same safe profile shape as the list row.
- **`POST /admins/:id/resend-invite`** (`admins:invite`) — regenerates and re-sends the link. `400 "Admin has already accepted their invite."` once they've set a password — nothing to resend after that.
- **`POST /admins/accept-invite`** (public, rate-limited, body `{ token, newPassword }`) — sets the password and returns `{ preAuthToken, mfaSetupRequired: true }`, landing the new admin in the exact same setup-mfa/verify-mfa flow as a first login (see `docs/admin-mfa-enrollment.md`). `400 "Invalid or expired invite link."` for a bad, expired, or already-used token — deliberately the same message in every case, no signal about which.
- **`PATCH /admins/:id/role`** (`admins:change_role`, body `{ roleId }`) — `400` if you target yourself, the role doesn't exist, or the target is the last active SUPER_ADMIN being changed away from that role.
- **`POST /admins/:id/deactivate`** (`admins:deactivate`) — revokes every one of the target's active sessions. `400` if you target yourself, they're already deactivated, or they're the last active SUPER_ADMIN.
- **`POST /admins/:id/reactivate`** (`admins:reactivate`, body `{ reason }`, required) — `400` if already active. Clears their MFA enrollment (`mfaEnabled` back to `false`) — they must run setup-mfa/verify-mfa again on next login, same as a brand new admin. They have no session until they log in again.
- **`POST /admins/:id/reset-mfa`** (`admins:reset_mfa`) — unchanged from the Phase 5/7 interim version.
- **`GET /audit`** (`audit:read` — SUPPORT, MODERATOR, ANALYST, SUPER_ADMIN) — read-only browser for `admin_audit_logs`. Filters: `adminId`, `action` (partial match), `targetType`, `targetId`, `outcome` (`success`|`failure`), plus the shared `page`/`limit`/`search`/`from`/`to` (date range is on when the audit event happened). Each row includes the redacted `before`/`after` snapshots, `reason`, `ipAddress`, `statusCode`.

## Phase 7 (scheduled jobs)

Admin-only, under `/api/admin/v1/system` — not tenant-facing. Same auth/permission model as every other admin endpoint (see Phase 5 below); `system:read` is additionally granted to ANALYST, `system:run_job` is SUPER_ADMIN only.

- `GET /system/jobs` — the most recent run (any outcome) of each job: `{ jobName, status: 'RUNNING'|'SUCCESS'|'FAILED'|'SKIPPED', startedAt, finishedAt, durationMs, rowsAffected, details, error, triggeredBy: 'schedule'|'manual' }[]`. `SKIPPED` means the job's lease lock was already held (an overlapping schedule tick or manual run) — not a failure. `details` is job-specific structured data (e.g. `purgeDeletedAccounts`'s per-account counts); most jobs leave it `null`.
- `GET /system/health` — `{ dbOk, failedAuditWrites, lastSuccessfulRunPerJob: [...same shape as above, SUCCESS only...] }`.
- `POST /system/jobs/:name/run` (body `{ dryRun?: boolean }`) — manually trigger a job right now. `name` is one of `reconcilePendingPayments`, `expireSubscriptions`, `trialEndingReminders`, `billOverdueSweep`, `usageSnapshots`, `cleanup`, `purgeDeletedAccounts`, `sendPurgeReminders`. `400` for an unknown name. Still takes the job's lease lock and writes a `job_runs` row like a scheduled run would — a manual run and the cron can never both run at once. `dryRun` is only honored by `purgeDeletedAccounts` (every other job ignores it) — a scheduled run is never a dry run.
- Nothing here changes any tenant-facing behavior directly, but several jobs now do for real what used to only be computed live: `expireSubscriptions` physically flips a lapsed subscription's `status` to `EXPIRED` and applies any scheduled downgrade (Phase 4's `pendingPlanId`) once the paid period actually ends, each with a notification; `trialEndingReminders` sends one notification at 3 days and 1 day before a trial ends (9:00 AM Nepal time); `billOverdueSweep` is the existing overdue-bill sweep, now actually scheduled.
- **`purgeDeletedAccounts` is built**: daily at 2:30 AM Nepal time, hard-deletes an account's owned businesses/families once it's been soft-deleted for 30 days (`ACCOUNT_PURGE_DAYS`), keeping payments/subscriptions (anonymized) for accounting. `sendPurgeReminders` (9:00 AM Nepal time) emails the owner + affected staff/family members 7 days before that. Soft-deleting an account immediately suspends its owned workspaces (reversible by restoring the account during the grace period); the email becomes registrable again only once the purge actually runs.

## Payment + admin fixes (post Phase 5)

- **New registration error**: `POST /auth/register` now returns `409` with `code: 'ACCOUNT_DELETED_CONTACT_SUPPORT'` (body `{ statusCode: 409, message: string, code: 'ACCOUNT_DELETED_CONTACT_SUPPORT' }`) when the email belongs to an account that's been soft-deleted by an admin — distinct from the plain `409 "Email already exists"` for a normal existing account. Show a "contact support" message, not a generic retry prompt. The email becomes registrable again automatically once the account is hard-purged (30 days after deletion by default — see the Phase 7 `purgeDeletedAccounts` job); there's no way to resolve this sooner from the frontend.
- No other contract changes — the payment-reliability fixes (gateway timeout, transaction/locking order, late-callback handling) and the admin send-password-reset token-leak hardening are internal-only.

## Phase 5 (admin endpoints)

Everything below is under `/api/admin/v1`, not tenant-facing — this section exists for whoever builds the internal admin dashboard, not the regular app frontend. Every route requires a `platform admin` bearer token (never a tenant token — the two are completely separate token systems) and is permission-gated per admin role; a role without the right grant gets a plain `403`. Every list endpoint is paginated (`page`/`limit`, capped at 100) and every mutating action that was asked to require a `reason` enforces it server-side (`400` if missing).

- **`GET /api/admin/v1/dashboard/stats`** (`dashboard:read` — SUPPORT, BILLING, ANALYST, SUPER_ADMIN; not MODERATOR) — `{ totalAccounts, signupsPerDay: [{date, count}], activeAccounts7d, activeAccounts30d, accountsPerPlan: [{planType, count}], activeTrials, trialToPaidConversion: {trialsStarted, converted}, mrr, revenueLast30Days, failedOrExpiredPaymentsLast30Days }`. All computed via aggregate SQL, not by loading every row.
- **Accounts** (`accounts:*`, mostly SUPPORT + SUPER_ADMIN; BILLING/MODERATOR/ANALYST only get `list`/`read`):
  - `GET /accounts` — filters `status` (`active`|`suspended`|`deleted`, defaults to excluding deleted), `plan` (plan type), plus the shared `search` (email/phone/name) and `from`/`to` (created date).
  - `GET /accounts/:id` — `{ profile, businesses: [{id,name,status,staffCount,productCount}], families: [{id,name,status}], subscription, subscriptionEvents, usage, sessions, recentSecurityEvents }`. Businesses/families show counts only, never their invoices/products/members/income/expense/loan records themselves.
  - `POST /accounts/:id/force-logout` — revokes every active session, no suspension. `{ revoked: number }`.
  - `POST /accounts/:id/send-password-reset` — triggers the same email the user's own "forgot password" flow sends.
  - `POST /accounts/:id/resend-verification` — `400` if the account is already verified (this only applies to an account still mid-registration).
  - `POST /accounts/:id/soft-delete` (body `{ reason? }`) / `POST /accounts/:id/restore` — a soft-deleted account is locked out of login and every tenant route exactly like a non-existent account (generic `401`, never reveals deletion), but every row is kept; restore reverses it completely. `400` if already in that state.
  - `suspend`/`reactivate` are unchanged from Phase 2.
- **Workspaces** (`workspaces:*`, SUPPORT + MODERATOR + ANALYST (list/read only for ANALYST/SUPPORT-without-suspend) + SUPER_ADMIN):
  - `GET /workspaces/businesses` / `GET /workspaces/families` — each row has `owner: {id, email, fullName, plan}`, `status`, `counts` (`{staff, products, invoices}` for a business; `{members}` for a family). Never the underlying records.
  - `GET /workspaces/businesses/:id` / `GET /workspaces/families/:id` — metadata (name, industry/country, currency, timezone/privacyMode, suspension info) plus the same counts. Same privacy rule.
  - `suspend`/`reactivate` are unchanged from Phase 2.
- **Subscriptions** (`subscriptions:*` — BILLING + SUPER_ADMIN only):
  - `GET /subscriptions` — filters `plan`, `status`, `expiringWithinDays` (N).
  - `GET /subscriptions/:id` — includes `events` (last 50) and `payments` (last 50, same sanitized shape as the tenant/admin payments endpoints — no raw gateway payload).
  - `POST /subscriptions/:id/override` — body `{ planId?, expiresAt?, reason }`. Always clears any pending scheduled downgrade (an explicit override wins).
  - `POST /subscriptions/:id/extend-trial` — body `{ days, reason }`. `400` if the subscription isn't currently `TRIAL`.
  - `POST /subscriptions/:id/cancel` — body `{ reason }`. `400` if already cancelled.
- **Plans** (`plans:list`/`plans:read` — BILLING + SUPER_ADMIN; `create`/`update`/`deactivate` — **SUPER_ADMIN only**, deliberately more restricted than day-to-day billing actions):
  - `GET /plans` / `GET /plans/:id` — includes entitlements (and, on detail, features).
  - `POST /plans` — body `{ type, name, priceMonthly, priceYearly, entitlements?: [{resource, limit?, unlimited?}], features?: [{feature, enabled}] }`. `409` if that `type` already exists (there are only 4 fixed types).
  - `PATCH /plans/:id` — any subset of `{ name, priceMonthly, priceYearly, entitlements?, features? }`; entitlements/features not mentioned are left unchanged.
  - `POST /plans/:id/deactivate` — `400` if any subscription still uses it (move them first via subscriptions override). Deactivating never affects accounts already on the plan — see Phase 3's expiry/downgrade docs for why nothing here deletes or hides anything.
- **Payments** admin endpoints are unchanged from Phase 4.
- **Privacy rule, enforced and tested**: no admin response, anywhere, ever includes an actual invoice/khata/customer/family-income/family-expense/loan/bill/allowance/budget/savings-goal/purchase/supplier record — only counts, metadata, and ids. A dedicated e2e test scans every admin GET endpoint's response body for this.

## Phase 4 (payments)

- **New endpoint**: `POST /subscription/checkout` — body `{ planId, billingCycle: 'monthly'|'yearly', gateway: 'ESEWA'|'KHALTI' }`. **There is no `amount` field** — the price always comes from the plans table server-side; sending one anyway gets a `400` (unknown-field rejection), not an ignored value. Response shape depends on the gateway:
  ```json
  // ESEWA
  { "paymentId": "...", "orderId": "...", "gateway": "ESEWA", "amount": 2499, "currency": "NPR", "warning": "...optional, see below...",
    "esewa": { "formUrl": "...", "fields": { "amount": "2499.00", "...": "..." } } }
  // KHALTI
  { "paymentId": "...", "orderId": "...", "gateway": "KHALTI", "amount": 2499, "currency": "NPR", "warning": "...optional...",
    "khalti": { "paymentUrl": "https://...khalti.../pay/..." } }
  ```
  For eSewa: build a real `<form>` from `esewa.fields` (as hidden inputs, key→value) and submit it to `esewa.formUrl` — don't `fetch()` it, eSewa expects a real browser form POST. For Khalti: just redirect the browser to `khalti.paymentUrl`. Possible errors: `404` (bad `planId`), `503` with a clear message if the selected gateway has no credentials configured on the server.
- **New behavior, not a new endpoint**: after the gateway redirects back, our own server (`GET /payments/callback/{esewa,khalti}`) verifies the transaction server-side and then 302-redirects the browser again — **always to `FRONTEND_URL/billing/success?orderId=...` or `FRONTEND_URL/billing/failed?reason=<short code>`**, never JSON, and never anything sensitive in the redirect URL itself (`reason` is always a short code like `not_verified`, `still_pending`, `payment_failed`, `missing_order_id` — never an amount or gateway-supplied data). The frontend never calls the callback URLs itself; it only needs pages at those two routes. `/billing/success` should confirm the plan actually changed by calling `GET /subscription/me` (the redirect alone doesn't carry plan details); `/billing/failed` can show a generic retry prompt keyed off `reason` if useful, but doesn't need to handle every code specially.
- **Plan changes — three different behaviors depending on what's being purchased relative to the account's current plan** (compared by `priceMonthly`, regardless of which `billingCycle` is actually being purchased):
  - **Renewal** (same plan as current): extends from the current `expiresAt` if it's still in the future — paying early never shortens what's already paid for. No `warning` in the checkout response.
  - **Upgrade** (pricier plan): takes effect **immediately** on successful payment — a brand-new period starts from the moment of payment, and *any remaining time on the old plan is lost, not carried over*. The checkout response's `warning` field says exactly this — **show it to the user before redirecting them to the gateway**, since it's irreversible once they pay.
  - **Downgrade** (cheaper plan): **never applied immediately** — the account keeps its current plan and limits for the rest of the period it already paid for. The downgrade is recorded and takes effect automatically once that period ends. The checkout response's `warning` field says when that will be. There is currently no endpoint to see or cancel a pending downgrade — if that's needed, it'll be a separate, explicitly-approved addition.
- **New endpoint**: `POST /subscription/payments/:id/check-status` (owner only, `404` if the payment isn't the caller's) — manually re-verifies a `PENDING`/`EXPIRED` payment of your own against the gateway. Useful if the user closed the tab/lost connectivity before the gateway's redirect ever reached `/payments/callback/...`. Response: `{ status: 'PENDING'|'COMPLETED'|'FAILED'|'REFUNDED'|'EXPIRED', success: boolean }`.
- A completed payment also creates an in-app notification (existing `GET /notifications` / `GET /notifications/unread-count` endpoints from Phase 2 — no new notification endpoint).
- **New admin endpoints** (not frontend-facing, BILLING or SUPER_ADMIN admin role only):
  - `GET /api/admin/v1/payments` — paginated, filters `status`, `gateway`, `accountId`, plus the shared `page`/`limit`/`search`/`from`/`to`. `search` matches `orderId`/`gatewayTxnId`.
  - `GET /api/admin/v1/payments/:id` — detail.
  - `POST /api/admin/v1/payments/:id/mark-refunded` — body `{ reason: string, keepAccess?: boolean }`. `400` if the payment isn't currently `COMPLETED`. **By default this also ends the linked subscription's current period immediately** (the account falls back to Free right away) — pass `keepAccess: true` to refund the money record without touching the account's access. This endpoint only updates our own records; the actual money movement always happens manually in the gateway's merchant dashboard (see `docs/payments-manual-test.md`).
  - Every payment response (tenant or admin) **never includes the gateway's raw verification payload** — that's stored for audit only, never serialized back.
- **Money handling**: every amount is NPR rupees in API responses (`amount: 2499`, not paisa) — the paisa/rupee distinction between Khalti and eSewa is purely an internal server-side detail (see `src/payments/money.ts`) and never reaches the frontend.
- **Reliability notes, no contract impact**: a payment whose gateway lookup comes back "still pending" (as opposed to confirmed failed) is left alone rather than permanently marked failed, so a later `check-status` call or an automatic reconciliation job can still resolve it later — don't treat `/billing/failed` as necessarily final; the user can retry `check-status` later via support if needed. Two callbacks/reconciliations racing for the same payment can only ever extend the subscription once.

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
