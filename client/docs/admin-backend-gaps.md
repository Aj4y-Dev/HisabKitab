# Admin panel — backend gaps

The admin panel (`src/app/admin/**`) is built mock-first against the real
admin backend (`server/src/admin-*`, `server/scripts/seed-admin-rbac.ts`),
which is confirmed far more complete than a typical "UI-first" phase — real
two-step MFA login, real RBAC, real job-run history, a real separate admin
audit log. The gaps below are the genuine, confirmed differences between
what exists today and what the panel's UI assumes. Each is mocked in
`src/mocks/handlers-admin-*.ts` to the target contract described, so wiring
the real endpoint later should be close to a no-op for the UI.

## 1. `/auth/me` doesn't return effective permissions

`GET /admin/v1/auth/me` returns `{ id, email, fullName, roleId, roleName,
mfaEnabled, isActive, lastLoginAt }` — no permission list. The panel carries
its own hardcoded mirror of the seeded role→permission matrix
(`src/features/admin-permissions/matrix.ts`, kept in sync by hand with
`server/scripts/seed-admin-rbac.ts`) and combines it with `roleName` from
`/me`. Ideal fix: `/me` should return effective permissions directly
(`["accounts:list", "accounts:read", ...]`) so the client never has to keep
a second copy of the matrix in sync.

## 2. No admin "list/revoke my own sessions" endpoints

Needed for the My Account page's Sessions section (Phase 4). No
`GET/DELETE /admin/v1/auth/sessions` exists yet — mirrors the same gap on
the tenant side. Mocked with a target contract matching the tenant app's.

## 3. Admin audit log `before` is always `null` in practice

The real `admin_audit_logs` table and its auto-populating interceptor are
real, but no mutation handler today actually sets `before` — every row has
`before: null`, only `after` populated. The audit detail diff-drawer
(Phase 4) is built to spec regardless, rendering `before` as "not captured"
rather than fabricating a populated value in the mock.

## 4. No dedicated admin OpenAPI document

One shared `/api/docs-json` spec for the whole backend; admin routes are
distinguished only by Swagger tag (`"Admin Auth"`, `"Admin Accounts"`,
etc.), not a separate document.

## 5. CORS hardcoded to `localhost:3000`

Server-side CORS config doesn't yet account for the admin panel being
served from the same origin as the tenant app — irrelevant while this
phase is mock-only, but whoever wires the real API should confirm the
admin routes are reachable from wherever `client/` is actually deployed.

---

Not building, and saying why rather than silently dropping scope: a
**Tickets** page (no backend module exists at all) and **impersonation**
("log in as this account" — mentioned only in a code comment, no route).
Neither was in the task's page list, so this is a non-decision, not a gap.

**Admin self-service password recovery is intentionally not supported —
this is a design decision, not a gap.** See `docs/admin-overview.md`'s
"Account recovery" section for the reasoning and the actual recovery path
(a SUPER_ADMIN reactivates the account / resets its MFA).
