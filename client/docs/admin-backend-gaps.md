# Admin panel — backend gaps

The admin panel (`src/app/admin/**`) is built mock-first against the real
admin backend (`server/src/admin-*`, `server/scripts/seed-admin-rbac.ts`),
which is confirmed far more complete than a typical "UI-first" phase — real
two-step MFA login, real RBAC, real job-run history, a real separate admin
audit log. The gaps below are the genuine, confirmed differences between
what exists today and what the panel's UI assumes. Each is mocked in
`src/mocks/handlers-admin-*.ts` to the target contract described, so wiring
the real endpoint later should be close to a no-op for the UI.

### Quick-reference table

All five are confirmed real against the backend's own code/docs — none
verified through an actual live integration run yet, since the admin panel
is still mock-first end to end. Full context for each is below.

| # | Title | Priority | Status |
|---|---|---|---|
| 1 | `/auth/me` doesn't return effective permissions | Low | done in backend |
| 2 | No admin "list/revoke my own sessions" endpoints | Low | done in backend |
| 3 | Admin audit log `before` is always `null` in practice | Low | done in backend |
| 4 | No dedicated admin OpenAPI document | Low | done in backend |
| 5 | CORS hardcoded to `localhost:3000` | Low | done in backend |

## 1. `/auth/me` doesn't return effective permissions — DONE (2026-12-15)

`GET /admin/v1/auth/me` now returns `{ id, email, fullName, roleId,
roleName, mfaEnabled, isActive, lastLoginAt, permissions }`, where
`permissions` is the role's effective grants flattened to
`"resource:action"` strings (e.g. `["accounts:list", "accounts:suspend",
...]`), computed from the same `admin_role_permissions` rows
`AdminPermissionGuard` already checks — `AdminRbacService
.getEffectivePermissions()`. SUPER_ADMIN's wildcard grant reports as a
single `"*:*"` entry rather than every permission enumerated (which would
go stale the moment a new one is added), so a consumer must special-case
`"*:*"` as "allow everything," same as the guard does server-side.
`src/features/admin-permissions/matrix.ts`'s hand-maintained mirror is no
longer load-bearing against the real backend, but is kept as the mock
layer's source of truth (`effectivePermissions()` added there) since no
generated client exists yet. See `server/docs/frontend-changes.md`.

## 2. No admin "list/revoke my own sessions" endpoints — DONE (2026-12-15)

`GET /admin/v1/auth/sessions` and `DELETE /admin/v1/auth/sessions/:id` are
now real (`AdminAuthService.listSessions`/`revokeSession`), mirroring the
tenant side's contract exactly: `{ id, device, ipAddress, lastActiveAt,
createdAt, isCurrent }[]`, and revoking the session making the request
itself is rejected with 400 (use Logout instead). Phase 4's My Account page
(`src/app/admin/(dashboard)/account/page.tsx`) now consumes this — the mock
side was missing these two routes until Phase 4 added them to
`handlers-admin-admins.ts` (same contract as above), so both halves are
closed now.

## 3. Admin audit log `before` is always `null` in practice — DONE (2026-12-15), now generic across every admin mutation

Two layers, both real now:

- **Manual** (unchanged from the first pass): `AdminAccountsService`'s
  status-changing mutations (suspend/reactivate/soft-delete/restore) set
  `req.auditBefore`/`req.auditAfter` themselves to a small, redacted
  `{ id, status, suspendedReason, deletedReason }` snapshot — needed
  because `status` is computed, not a raw column. Still not what's
  returned to the HTTP caller (unchanged, not a breaking API change).
- **Automatic** (new): every other admin mutation gets before/after for
  free via `@AdminAuditTarget({ entity, idParam? })` on the controller
  (class- or method-level) — `AdminAuditInterceptor` loads that entity
  by primary key (redacted via `redactSensitive`) immediately before the
  handler runs and again right after it succeeds, with no per-service
  code. A manual `req.auditBefore`/`auditAfter` (as above) always wins
  over the automatic load when both are present. Applied to every
  admin controller: accounts (`User`, alongside the manual override),
  subscriptions (`Subscription`), plans (`Plan`), workspaces (`Business`/
  `Family`, per-method since one controller covers both), payments
  (`Payment`), admin-management (`PlatformAdmin`), and admin-auth's
  session-revoke route (`AdminSession`). A route with no natural entity
  to diff (the job-trigger route, and admin-auth's own
  login/setup-mfa/verify-mfa/refresh/logout/change-password, which all
  act on the calling admin's own record/session keyed by token rather
  than a route `:id`) is marked `@AdminAuditNoTarget('<reason>')`
  instead — a new route-walking e2e test
  (`admin-audit-target-coverage.e2e-spec.ts`) fails the build if any
  non-GET admin route has neither.

Confirmed with e2e tests for all three shapes: accounts suspend
(`before.status === "active"`, `after.status === "suspended"`, manual),
a plan price change, and an admin role change (both automatic, entity
loaded purely from the decorator).

**Real bug found and fixed along the way**: writing the role-change
e2e test (checking the audit row's before/after `roleId` actually
differed) surfaced that `AdminManagementService.changeRole` was
silently a no-op — it mutated `target.roleId` but never updated the
already-loaded `target.role` relation object, and since TypeORM
resolves a ManyToOne's FK column from the *relation* at save time, the
old role always won. The `200` response looked correct only because it
handed back `newRole` directly rather than re-reading what was actually
saved. Changing an admin's role via the API had no effect at all in
production until now.

Also fixed in passing: `redactSensitive`'s `mfa` pattern was redacting
`PlatformAdmin.mfaEnabled` (a plain boolean, not a secret) — harmless
before since no snapshot ever included it, but the new automatic
PlatformAdmin snapshots do. Narrowed to `mfa(?!enabled)`.

## 4. No dedicated admin OpenAPI document — DONE (2026-12-15)

`GET /api/admin/docs-json` (HTML explorer at `/api/admin/docs`) is now a
second Swagger document, generated via `SwaggerModule`'s `include` option
scoped to just the admin-* feature modules — a platform-admin client can
target this without ever seeing the tenant API surface. The original
`/api/docs-json` is unchanged (still documents everything, admin routes
included, distinguished only by tag) — this is additive, not a
replacement.

## 5. CORS hardcoded to `localhost:3000` — DONE (2026-12-15)

Server CORS now reads two env vars — `FRONTEND_URL` (tenant, existing)
and `ADMIN_FRONTEND_URL` (new, defaults to `FRONTEND_URL`) — and allows
both origins, with credentials. Today they're the same value (the admin
panel is served from the same Next app as the tenant frontend), but
production can now point the admin panel at a different
subdomain/deployment without a further server change. `PATCH` was also
added to the allowed methods list, which had been missing even for the
tenant API — without it, a cross-origin `PATCH` (plan update, admin role
change) failed CORS preflight.

---

Not building, and saying why rather than silently dropping scope: a
**Tickets** page (no backend module exists at all) and **impersonation**
("log in as this account" — mentioned only in a code comment, no route).
Neither was in the task's page list, so this is a non-decision, not a gap.

**Admin self-service password recovery is intentionally not supported —
this is a design decision, not a gap.** See `docs/admin-overview.md`'s
"Account recovery" section for the reasoning and the actual recovery path
(a SUPER_ADMIN reactivates the account / resets its MFA).
