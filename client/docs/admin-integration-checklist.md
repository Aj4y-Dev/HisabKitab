# Admin integration checklist

Same purpose as `docs/integration-checklist.md`, admin side. Gap numbers
refer to `docs/admin-backend-gaps.md`. All five gaps there are already
`done in backend`, so this list is mostly "re-verify the mock's assumed
shape still matches," not "wait on the backend."

## 1. Auth

| Page | Endpoints | Gaps | Verify with mocks off |
|---|---|---|---|
| `/admin/login`, `/admin/mfa`, `/admin/mfa/setup` | `/auth/{login,setup-mfa,verify-mfa,refresh}` | — | Two-step login (password → MFA) actually issues a session; idle timeout (25-min warning, 30-min logout) matches `ADMIN_SESSION_IDLE_TIMEOUT_MINUTES`'s real server-side value. |
| `/admin/invite/[token]` | `/admins/accept-invite` | — | Accept → straight into MFA setup, same as a tenant invite. |
| Dev "view as role" toolbar | `/auth/me` | #1 (closed) | `permissions` returned by `/me` matches what `useAdminPermissions()` expects — the hand-maintained `BASE_MATRIX` mirror in `matrix.ts` is mock-only now; confirm it hasn't drifted from the real seed (`server/scripts/seed-admin-rbac.ts`) before trusting it for anything beyond mock-mode role switching. |
| `/admin/account` | `/auth/{sessions,change-password}` | #2 (closed) | Session list's `isCurrent` flag matches the browser making the request; revoking a non-current session actually signs it out; changing password revokes every other session. |

## 2. Accounts and workspaces

| Page | Endpoints | Gaps | Verify with mocks off |
|---|---|---|---|
| `/admin/accounts`, `/admin/accounts/[id]` | `/accounts/**` | — | Suspend/reactivate/force-logout/delete/restore all take effect against the real tenant session (a force-logout should actually invalidate that account's tokens). |
| `/admin/workspaces/{businesses,families}/[id]` | `/workspaces/**` | — | A SYSTEM-cascaded suspension (from a deleted owner account) is distinguishable from an admin-initiated one, and reactivating it does not silently restore the owner account. |

## 3. Billing

| Page | Endpoints | Gaps | Verify with mocks off |
|---|---|---|---|
| `/admin/subscriptions/[id]` | `/subscriptions/**` | — | Override/extend-trial/cancel all write a real event to the subscription's own history, not just the admin audit log. |
| `/admin/plans` | `/plans/**` | — | Deactivating a plan with active subscribers is actually blocked server-side, not just disabled in the UI. |
| `/admin/payments/[id]` | `/payments/**` | — | "Check status" re-verifies against the real gateway; mark-refunded only updates HisabKitab's own record (the real gateway-side refund stays a manual step — confirm the copy on that dialog still matches reality). |

## 4. Platform

| Page | Endpoints | Gaps | Verify with mocks off |
|---|---|---|---|
| `/admin/admins`, `/admin/admins/[id]` | `/admins/**` | #1 (closed) | Self-protection (can't change own role/deactivate self) and the last-active-SUPER_ADMIN guard are enforced server-side, matching the mock's own `recomputeLastSuperAdmin()` behavior — these must never be UI-only. |
| `/admin/audit` | `/audit/**` | #3 (closed) | `before`/`after` is now populated generically for every mutation (not just the manually-instrumented ones) and redaction (`password|secret|token|mfa|otp|refreshtoken`) actually happens server-side — confirm the real API doesn't ever return an unredacted sensitive field the mock happens to also redact, masking a real leak. |
| `/admin/system` | `/system/{jobs,health}`, job-run endpoints | — | `lastSuccessfulRunByJob` reflects real job executions; the dry-run preview for `purgeDeletedAccounts` matches what a real run would actually purge. |

## Dedicated admin OpenAPI document (gap #4, closed)

Once the admin API has its own filtered OpenAPI document (rather than tag-filtering the shared spec), point an orval config at it the same way `client/orval.config.ts` does for the tenant spec, instead of hand-maintaining `src/api/admin-types.ts`. Not done in this pass — noted here so it isn't lost.

## CORS (gap #5, closed)

Confirm the real `ADMIN_FRONTEND_URL` env var on the backend matches whatever hostname `NEXT_PUBLIC_ADMIN_HOST` is set to in each deploy — a mismatch here fails silently as CORS errors in the browser console, not a clear error message.
