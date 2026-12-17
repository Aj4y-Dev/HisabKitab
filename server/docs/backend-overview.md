# Backend overview

A map of the system as it stands today — not a changelog (see
`docs/frontend-changes.md` for that) and not exhaustive, just enough to
orient someone new to the codebase. NestJS 11 + TypeORM + Postgres
(Neon). Tenant API has no path prefix besides its resource name (e.g.
`/auth`, `/businesses`); every admin route lives under
`/api/admin/v1`.

## Modules

**Tenant identity & security**
- `auth` — registration (multi-step, token-driven, not raw `userId`),
  login, refresh, password reset/change, sessions. `entitlements` —
  plan-limit and feature-flag enforcement (guards + decorators).

**Tenant business domain**
- `businesses`, `staff`, `product`, `category`, `customer`, `supplier`,
  `invoice`, `invoice-item`, `purchase`, `purchase-item`,
  `stock-transaction`, `khata-entry`, `expense` — one shop's worth of
  inventory, sales, purchasing, and informal credit-ledger tracking.
- `families`, `family-members`, `family-income`, `family-expense`,
  `budget`, `bill`, `loan`, `savings-goal`, `goal-contribution`,
  `allowance` — the parallel personal/family-finance side. A single
  account can own businesses, families, both, or neither.
- `audit-logs` — tenant-facing per-workspace activity log (distinct
  from the admin audit log below).

**Billing**
- `plans`, `subscription`, `payments`, `notifications` — plan catalog,
  the account's current subscription + its event history, gateway
  checkout/verification, and the in-app notifications both billing and
  workspace-suspension events send.

**Platform admin** (all under `/api/admin/v1`, separate identity from
tenant users — see Auth model)
- `admin-auth` — admin login/MFA/sessions.
- `admin-rbac` — roles and their resource:action permission grants.
- `admin-audit` — append-only audit log of every mutating admin
  action, plus the read-only viewer (`GET /audit`).
- `admin-management` — admin CRUD: invite, accept-invite, change role,
  deactivate/reactivate, reset MFA.
- `admin-accounts` — tenant account support actions: suspend, soft-
  delete/restore, force-logout, resend verification, send password
  reset.
- `admin-workspaces`, `admin-dashboard`, `admin-subscriptions`,
  `admin-plans`, `admin-payments` — workspace moderation, aggregate
  stats, and billing-support actions on subscriptions/plans/payments.
- `admin-system` — job run history/health, manual job trigger.
- `jobs` — the scheduled jobs themselves (see Scheduled jobs below).

**Shared infrastructure** (`common/`)
- `mail` — all outbound email (OTP, password reset, admin invite,
  purge warnings).
- `pagination` — the `{ data, meta: {page,limit,total} }` shape every
  list endpoint uses, plus the shared query DTO.
- `crypto` — AES-256-GCM box for encrypting stored TOTP secrets.
- `utils` — audit redaction, request-meta extraction, token
  generation, misc.

## Auth model

**Tenant and admin are two completely separate identity systems** —
different entity tables (`users` vs `platform_admins`), different JWT
secrets/audiences/issuers, different session tables
(`account_sessions` vs `admin_sessions`), different guards. A token
from one is never valid on the other's routes.

**Tenant**: access token (15m default) + refresh token, the refresh
token in an `httpOnly` cookie, backed by a multi-session
`account_sessions` row (so logging in on a new device doesn't sign out
others). `JwtAuthGuard` is the global `APP_GUARD` — every tenant route
requires it unless marked `@Public()`. `AccountStatusGuard` runs right
after it, 401/403-ing a request whose session was revoked or account
suspended within ~30s of either happening, rather than waiting for the
access token to expire. No MFA on the tenant side.

**Admin**: two-step login. Step 1 (`POST /auth/login`, password only)
returns a short-lived (5m) **pending**-audience token — not a session.
Step 2 (first time: `setup-mfa` then `verify-mfa`; every time after:
just `verify-mfa` with a TOTP code) exchanges that for a real
**authenticated**-audience access token + refresh cookie, backed by an
`admin_sessions` row. The pending/authenticated audiences are
cryptographically distinct — a pending token is physically rejected by
every route except setup-mfa/verify-mfa, and vice versa. 5 failed
password or MFA attempts locks the account 15 minutes. An admin
created via invite (`POST /admins/invite`) has no password until they
accept; `reactivateAdmin` clears MFA enrollment, forcing re-enrollment.
`AdminIpAllowlistGuard` optionally restricts everything to
`ADMIN_IP_ALLOWLIST` (no-op if unset).

Every admin route carries `@AdminRoute()` (lets the tenant
`JwtAuthGuard` skip it entirely) and, except the handful of
intentionally public ones (admin login, accept-invite), is wrapped in
`AdminJwtGuard` + `AdminPermissionGuard`.

## RBAC

Five fixed roles (`src/admin-rbac/enums`): `SUPER_ADMIN`, `SUPPORT`,
`BILLING`, `MODERATOR`, `ANALYST`. Permissions are `resource:action`
pairs in `admin_role_permissions`, checked by `AdminPermissionGuard` +
`@AdminPermission('resource:action')` on each route.
`SUPER_ADMIN` holds a `*:*` wildcard. Seeded by
`pnpm run seed:admin-rbac` (`scripts/seed-admin-rbac.ts`, idempotent —
safe to re-run, never deletes a grant).

| Resource | SUPPORT | BILLING | MODERATOR | ANALYST |
|---|---|---|---|---|
| `accounts` (list/read) | ✓ | ✓ | ✓ | ✓ |
| `accounts` (suspend/reactivate/force_logout/send_password_reset/resend_verification/impersonate/delete/restore) | ✓ | | | |
| `workspaces` (list/read) | ✓ | | ✓ | ✓ |
| `workspaces` (suspend/reactivate) | | | ✓ | |
| `subscriptions` (all) / `payments` (all) | | ✓ | | |
| `plans` (list/read) | | ✓ | | |
| `tickets` (all) | ✓ | | ✓ | |
| `dashboard:read` | ✓ | ✓ | | ✓ |
| `audit:read` | ✓ | | ✓ | ✓ |
| `system:read` | | | | ✓ |
| `admins:*`, `plans` (create/update/deactivate), `subscriptions`/`payments` write actions, `system:run_job` | **SUPER_ADMIN only** (wildcard) |||

`admins:*` (list/invite/change_role/deactivate/reactivate/reset_mfa)
has no explicit seed row for any non-SUPER_ADMIN role — same pattern
as `system:run_job`. Widening one of these to another role later is a
one-line addition to `PERMISSION_MATRIX` in the seed script, nothing
in the guard/decorator layer needs to change.

## Entitlements & plans

4 fixed plan types (`PlanType`): `free`, `basic`, `pro`, `enterprise`.
A plan has:
- **Entitlements** (`ResourceType`: `business`, `family`, `staff`,
  `product`, `invoice_monthly`) — numeric limits, enforced by
  `EntitlementGuard`/`@RequiresEntitlement()`. `staff`/`product`/
  `invoice_monthly` are scoped *per business*; `business`/`family` are
  account-wide totals.
- **Features** (`FeatureKey`: `family_module_enabled`,
  `reports_enabled`, `export_enabled`) — on/off gates via
  `FeatureGuard`/`@RequiresFeature()`.

Every account gets a 14-day FREE-plan trial automatically on
completing registration. `EntitlementService.getEffectivePlan` is a
live fallback (keys off `expiresAt`, not just `status`), so enforcement
is correct even in the window before the `expireSubscriptions` job
physically flips an expired row's status. Seeded via
`pnpm run seed:plans`; managed afterward via the `admin-plans`
endpoints (SUPER_ADMIN-only for create/update/deactivate; BILLING can
read).

## Payment flow

Gateways: eSewa, Khalti (`src/payments/gateways`). `POST
/subscription/checkout` looks the price up server-side (never trusts a
client-supplied amount) and returns gateway-specific redirect
instructions. The gateway redirects the browser to
`GET /payments/callback/{esewa,khalti}` (public, query-param only,
every outcome — even a crash — ends in a redirect, never a JSON error)
which calls `PaymentsService.verifyAndTransition`: verify with the
gateway **before** opening any DB transaction (no network call ever
happens while holding a row lock), then a short transaction that locks
the `Payment` row, re-checks it's still `PENDING`/`EXPIRED`, and
completes it + activates the subscription. The `reconcilePendingPayments`
job re-runs this same core logic for anything still unresolved after
48h (a late/missed callback). Refunding
(`admin-payments POST /:id/refund`) keeps the payment row (anonymized
on account purge, never deleted) for accounting.

## Scheduled jobs

`@nestjs/schedule`, gated by `JOBS_ENABLED` (default true, false under
`NODE_ENV=test`). Every job runs through `JobRunnerService`, which
takes a lease lock first (`job_locks` table — a plain row lease, not
Postgres advisory locks, which don't survive Neon's pooled connection;
see `JobLockService`'s own comment) and always writes a `job_runs` row
(`SUCCESS`/`FAILED`/`SKIPPED`), never throwing out of the scheduler.
`GET /system/jobs`/`health` and `POST /system/jobs/:name/run` (SUPER_ADMIN,
optional `dryRun` — only `purgeDeletedAccounts` honors it) expose this.

| Job | Schedule | Lease |
|---|---|---|
| `reconcilePendingPayments` | every 15 min | 30 min, renews per payment |
| `expireSubscriptions` | hourly | 10 min |
| `billOverdueSweep` | daily 00:20 UTC | 10 min |
| `trialEndingReminders` | daily 09:00 Asia/Kathmandu | 10 min |
| `sendPurgeReminders` | daily 09:05 Asia/Kathmandu | 10 min |
| `cleanup` | daily 02:00 Asia/Kathmandu | 10 min |
| `usageSnapshots` | daily 02:15 Asia/Kathmandu | 10 min |
| `purgeDeletedAccounts` | daily 02:30 Asia/Kathmandu | 30 min, renews per account |

User-facing jobs (trial/purge reminders) run at a local morning hour;
maintenance jobs run overnight. `purgeDeletedAccounts` hard-deletes an
account's owned businesses/families once soft-deleted for
`ACCOUNT_PURGE_DAYS` (default 30), anonymizing (not deleting)
payments/subscriptions/subscription_events/audit_logs; soft-delete
itself immediately suspends owned workspaces, reversible by restoring
the account during the grace period.

## Environment variables

- **DB**: `DATABASE_URL` (dev), `DATABASE_URL_TEST` (e2e only — never
  the same host as `DATABASE_URL`), `KNOWN_SAFE_DB_HOSTS` (hosts
  migration/seed scripts may run against without `--confirm`).
- **Tenant auth**: `JWT_ACCESS_SECRET`/`JWT_REFRESH_SECRET`,
  `JWT_ACCESS_EXPIRES_IN`/`JWT_REFRESH_EXPIRES_IN`.
- **Admin auth**: `ADMIN_JWT_ACCESS_SECRET`/`ADMIN_JWT_REFRESH_SECRET`
  (separate from tenant's), `ADMIN_JWT_ACCESS_EXPIRES_IN`/
  `ADMIN_JWT_REFRESH_EXPIRES_IN` (default 15m/7d),
  `ADMIN_SESSION_IDLE_TIMEOUT_MINUTES` (default 30),
  `ADMIN_MFA_ENCRYPTION_KEY` (32-byte hex, AES-256-GCM key for stored
  TOTP secrets), `ADMIN_IP_ALLOWLIST` (optional, comma-separated).
- **Mail**: `SMTP_HOST`/`SMTP_PORT`/`SMTP_USER`/`SMTP_PASS`,
  `MAIL_FROM`, `SENDER_EMAIL`.
- **Payments**: `ESEWA_MERCHANT_CODE`/`ESEWA_SECRET_KEY`/
  `ESEWA_FORM_URL`/`ESEWA_STATUS_URL`,
  `KHALTI_SECRET_KEY`/`KHALTI_INITIATE_URL`/`KHALTI_LOOKUP_URL`,
  `API_BASE_URL` (this API's own public base URL, used to build the
  gateway return URLs). Missing vars for one gateway fail that
  gateway closed (503) rather than blocking boot.
- **Jobs**: `JOBS_ENABLED`, `ACCOUNT_PURGE_DAYS`.
- **Misc**: `FRONTEND_URL` (used to build email links — password
  reset, admin invite), `NODE_ENV`, `SEED_ADMIN_EMAIL`/
  `SEED_ADMIN_PASSWORD`/`SEED_ADMIN_FULL_NAME` (one-time, for
  `seed:super-admin` only).

See `.env.example` for the full, authoritative list with defaults.

## Running migrations, seeds, and tests

```bash
# Schema changes — generate from entity diffs, never `synchronize`.
pnpm run migration:generate src/migrations/SomeName
pnpm run migration:run
pnpm run migration:revert          # one step back

# Reference data (idempotent, safe to re-run).
pnpm run seed:admin-rbac           # 5 roles + their permission grants
pnpm run seed:plans                # 4 plan types + entitlements/features
pnpm run seed:super-admin          # first SUPER_ADMIN (reads SEED_ADMIN_* env vars)

# Unit tests.
pnpm run test

# e2e tests — ALWAYS against DATABASE_URL_TEST, never dev. global-setup.ts
# refuses to run if that's unset or shares a host with DATABASE_URL, runs
# pending migrations against the test branch, then truncates every table
# except migrations/admin_audit_logs/admin_roles/admin_role_permissions.
# maxWorkers is pinned to 1 — every spec file runs strictly one at a time
# against the same shared test DB.
pnpm run test:e2e
```

## Coding conventions

**Changing a relation: never assign the scalar FK column alone on an
entity that was loaded with that relation.** Most entities here map a
`ManyToOne` both ways — a plain scalar column (`budget.memberId`) and
the `@JoinColumn`-backed relation object (`budget.member`) pointing at
the same underlying column. If a row was fetched with that relation
included (`relations: { member: true }`, `leftJoinAndSelect`, or
`eager: true`) and a handler then does `budget.memberId = newId` and
calls `save()`, TypeORM resolves the FK column from the **relation**
object at save time, not the scalar — so the reassignment silently
no-ops and the old value stays in the database, even though the
in-memory object (and therefore the HTTP response) looks correct. This
bug shipped twice independently
(`AdminManagementService.changeRole`, `BillService.markAsPaid`) and
was then found by audit in four more places (`BudgetService`,
`LoanService`, `FamilyExpenseService`, `SavingsGoalService`,
`SubscriptionService.upgrade`) — see
`test/typeorm-relation-fk-regression.e2e-spec.ts`. Three ways to avoid
it, in order of preference:

1. **Keep both in sync, using `setRelation` from
   `src/common/utils/relation.util.ts`** —
   `setRelation(budget, 'member', 'memberId', member)` sets both
   `budget.member` and `budget.memberId` from one value in one call,
   so there's no way to update one and forget the other. `related` is
   either the full related entity if you already have it, or a
   minimal `{ id }` reference when you don't (TypeORM only needs the
   primary key to resolve the FK) — pass `null` to clear a nullable
   relation. **Always use this helper, including on a plain
   `entity.fooId = x` reassignment** (not just after
   `Object.assign(entity, dto)`) — a hand-written
   `entity.foo = x; entity.fooId = x.id;` pair is exactly the shape
   that already regressed twice before this helper existed. This is
   what every fix above does now.
2. **Don't load the relation you're not displaying.** If the handler
   never needs the related object, fetch the row with a plain
   `findOne({ where })` — no `relations` — so there's nothing stale to
   conflict with the scalar. Most `findOne()`s that back a simple PATCH
   already do this; the risk is specifically a `findOne()` written for
   a GET response (which legitimately wants the relation loaded) being
   reused by an `update()` that also reassigns that FK.
3. **Or skip entity hydration entirely for the FK change** — a
   `repository.update(id, { memberId: newId })` or
   `createQueryBuilder().update(Entity).set({ memberId: newId })`
   writes the column directly with no entity/relation involved, so
   there's nothing to go stale. Prefer option 1 when the handler
   already has the full entity loaded for other reasons (validation,
   returning it in the response); reach for this when it doesn't.

Before merging any change that reassigns a `*Id` field on an entity
variable: check whether that same variable's `find`/`findOne` call
included the corresponding relation. If it did, confirm the relation
object is also being kept in sync via `setRelation` (or deliberately
isn't being loaded in the first place).

**This is also checked automatically, two ways:**
- `local/no-stale-relation-fk` (`eslint-rules/no-stale-relation-fk.js`,
  warn-level) flags a plain `entity.fooId = x` reassignment when the
  class also loads a `foo` relation somewhere and never reassigns
  `foo` itself (directly, or via `setRelation(entity, 'foo', ...)`,
  which it also recognizes). Syntactic and class-scoped, so it can
  false-positive on two genuinely unrelated entities in one class that
  happen to share a relation name — a finding is a prompt to go look,
  not proof.
- `src/common/utils/relation-safety.static-check.spec.ts` (runs with
  `pnpm run test`, the unit suite) catches the shape the ESLint rule
  can't: `Object.assign(entity, dto)`, which never names the field
  it's about to reassign in the source text at all — only on `dto`'s
  *type*. Using the real TypeScript checker (not a regex) to resolve
  that type, it fails the build if any `Object.assign` call's DTO has
  an FK-shaped field (`fooId`, or `paidBy`/`performedBy`/`createdBy`)
  matching a real relation (`foo`) on the entity, with no
  `setRelation(entity, 'foo', ...)` call covering it in the same
  function. If a field genuinely should never be reassignable via
  PATCH, remove it from the Update DTO instead (as
  `UpdateAllowanceDto`/`UpdateFamilyIncomeDto` already do for
  `childId`/`parentId`/`memberId`) rather than leaving it to silently
  no-op.

Every migration is checked for drift before being considered done:
`pnpm run typeorm -- migration:generate -d src/data-source.ts --check src/migrations/DriftCheck`
should print "No changes in database schema were found" against dev
after running the real migration — if it doesn't, the entities and the
migration disagree about something.
