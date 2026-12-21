# Tenant integration checklist

Pages grouped in the order they should be verified once the real backend is
wired up (`NEXT_PUBLIC_API_MOCKING=disabled`, `NEXT_PUBLIC_API_URL` pointed
at the real API) — auth first, then the entities everything else depends
on, then the features built on top of them. Gap numbers refer to
`docs/backend-gaps.md`; "closed" means the backend row is `done in backend`
there. Nothing in this app has been verified through an actual live
integration run yet — every row below is "what to check first," not
"already confirmed."

## 1. Auth and account

| Page | Endpoints | Gaps | Verify with mocks off |
|---|---|---|---|
| `/login`, `/register`, `/forgot-password`, `/reset-password` | `/auth/{register,verify-otp,resend-otp,choose-plan,set-password,login,forget-password,reset-password}` | — | Full register→password flow returns a real `accessToken`; conflict sentinels (`taken@`, `9800000000`, `deleted@`) have no mock-only meaning against the real API — re-test those paths with real duplicate data. |
| `/invite/[token]`, `/register?invite=` | `/invite/:token`, `/invite/:token/{accept,decline}` | #2, #30, #34 (closed) | Accept lands in the correct workspace with the correct role for both a staff invite and a family invite; an expired invite fails gracefully (Phase 9 test covers this via `page.clock`, not a real expiry). |
| `/dashboard/settings/profile`, `/security`, `/activity` | `/auth/change-password`, `/auth/sessions`, `/account/security-events` | #36, #37 (closed) | Changing password actually revokes other sessions; `isCurrent` on the session list matches the browser making the request. |
| Tenant self-delete (Settings → danger zone) | account delete endpoint | #38 (closed) | Soft-delete actually blocks login and the account shows "deleted" to support tooling, not just the UI. |

## 2. Workspaces and permissions

| Page | Endpoints | Gaps | Verify with mocks off |
|---|---|---|---|
| Workspace switcher, `/onboarding/create-workspace` | `/businesses`, `/families` | #39 (closed) | The caller's role on each workspace comes back correctly — this drives every permission check downstream. |
| Staff list/invite (`/dashboard/b/[id]/staff`) | `/staff/**`, `/permissions` | #2, #3, #25 (closed) | A staff member's edited permission set actually changes what `usePermissions()` allows, not just what's stored. |
| Family members (`/dashboard/f/[id]/members`) | `/family-members/**` | #6, #28 (closed) | `privacyMode` and role (`owner`/`adult`/`child`) correctly restrict what a `child` sees — this is enforced server-side for real now, not just hidden client-side. |

## 3. Core business entities

| Page | Endpoints | Gaps | Verify with mocks off |
|---|---|---|---|
| Products (`/dashboard/b/[id]/products/**`) | `/products/**`, `/categories/**` | #16 (closed) | Deleting a product with invoice/purchase history behaves as documented (blocked or soft-deleted, not a silent 500). |
| Customers (`/dashboard/b/[id]/customers/**`) | `/customers/**` | #20 (closed) | `lastActivity` and credit balance reflect real data, not the mock's synthetic numbers. |
| Suppliers (`/dashboard/b/[id]/suppliers/**`) | `/suppliers/**` | #4 (closed) | The ledger (payments + purchases combined) matches what Purchases/Payments show independently — no double-counting. |
| Invoices (`/dashboard/b/[id]/invoices/**`) | `/invoices/**` | #19, #20, #21, #22 (closed) | Line items, `amountPaid`/`amountDue`, and cancellation side effects (stock reversal, customer balance) all match the documented contract. |
| Purchases (`/dashboard/b/[id]/purchases/**`) | `/purchases/**` | #23 (closed) | Line items post correctly; stock increments match. |
| Stock (`/dashboard/b/[id]/stock/**`) | `/stock-transactions/**` | #5, #14, #18 (open) | CSV export is still client-side-only (#14/#18 remain open) — confirm this is still an acceptable workaround before any volume grows past "fetch everything, then filter." |

## 4. Reporting and aggregates

| Page | Endpoints | Gaps | Verify with mocks off |
|---|---|---|---|
| Business overview (`/dashboard/b/[id]`) | dashboard aggregate endpoint | #13 (closed) | KPI numbers match a manual recompute from the underlying entities for at least one seeded period. |
| Business reports (`/dashboard/b/[id]/reports`) | reports aggregate endpoint | #24 (closed) | Every report tab's numbers reconcile with the equivalent raw list (e.g. Sales report total vs. summing Invoices). |
| Family overview (`/dashboard/f/[id]`) | family dashboard aggregate | #29 (closed) | Same reconciliation check, family side. |
| Family reports (`/dashboard/f/[id]/reports`) | reports aggregate | #24, #29 (closed) | Same. |

## 5. Family budgeting features

| Page | Endpoints | Gaps | Verify with mocks off |
|---|---|---|---|
| Income (`/dashboard/f/[id]/income`) | `/family-income/**` | #31 (open) | "Add every month" recurring reminder is still UI-only acknowledgment — no real schedule gets created. Flag to users until this backend gap closes. |
| Bills (`/dashboard/f/[id]/bills`) | `/bills/**` | #32 (closed) | Mark-paid dialog's fields (date, method, note) all persist. |
| Budgets (`/dashboard/f/[id]/budgets`) | `/budgets/**` | — | Progress calculation matches a manual recompute. |
| Loans, Savings Goals | `/loans/**`, `/savings-goals/**`, `/goal-contributions/**` | — | Payment/contribution history totals match the goal/loan's own running balance field. |

## 6. Billing and search

| Page | Endpoints | Gaps | Verify with mocks off |
|---|---|---|---|
| `/pricing`, checkout redirect, `/billing/{success,failed}` | `/subscription/**`, checkout endpoints | #17, #33 (closed) | Feature flags from `GET /subscription/me` actually gate the right UI; payment history and scheduled-downgrade display match the real gateway's own records. |
| Global search (command palette) | `/businesses/:id/search`, `/families/:id/search` | #35 (closed) | A child family-role viewer's search results still exclude the Members group and anything outside their visible goals (privacy enforced server-side, not just filtered client-side — re-run the Phase 8 privacy tests' assertions by hand against the real API). |

## Not yet backed by a real endpoint (verify this hasn't changed before relying on it)

- #14/#18 — stock-transactions CSV export (client-side workaround in place).
- #15 — bulk "create purchase" from low/out-of-stock selection (UI links to Purchases instead).
- #26 (second half) — `invoiceNumberPrefix`/`defaultTaxRate` missing from the generated client models (regenerate the client once the spec includes them — no server change needed).
- #27 — IRD-compliant invoicing (explicitly out of scope for now).
- #31 — recurring-income reminder.
