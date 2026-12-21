# Admin panel — overview

The HisabKitab platform admin panel lives inside this app, at
`src/app/admin/**`, rather than as a separate Next.js project — same
`package.json`, build, and deploy as the tenant app. In production the two
surfaces are split by hostname (`src/proxy.ts`): `/admin/**` only resolves
on `NEXT_PUBLIC_ADMIN_HOST`, and that host redirects anything that isn't
`/admin/**` back to `/admin`. See `docs/admin-backend-gaps.md` for the
confirmed gaps between the real admin backend and what the panel's UI
assumes, and `docs/frontend-overview.md` for the tenant side's equivalent
(mock system, data flow, and consistency conventions are shared between the
two — this doc only covers what's admin-specific).

## Structure

- `src/app/admin/**` — `login`, `mfa`, `mfa/setup`, `invite/[token]` are
  public (pre-session) pages; everything under `(dashboard)/**` is the
  authenticated shell (`AdminAuthGuard` + `AdminSidebar`/`AdminTopbar`).
  Route groups mirror the nav: `accounts`, `workspaces/{businesses,families}`,
  `subscriptions`, `plans`, `payments`, `admins`, `audit`, `system`,
  `account` (My Account).
- `src/features/admin-*/**` — one folder per resource (`admin-accounts`,
  `admin-workspaces`, `admin-subscriptions`, `admin-plans`,
  `admin-payments`, `admin-admins`, `admin-audit`, `admin-system`,
  `admin-account`), each a thin `hooks.ts` wrapping `customInstance` against
  `/admin/v1/**`. `admin-permissions/matrix.ts` is the permission-matrix
  mirror (see below).
- `src/components/admin/**` — the admin shell chrome: `admin-sidebar.tsx` /
  `sidebar-nav-content.tsx` (nav, driven by `nav-config.ts`'s `ADMIN_NAV`),
  `admin-topbar.tsx`, `admin-user-menu.tsx`, `reason-confirm-dialog.tsx`
  (the shared sensitive-action dialog — 10-char-minimum reason, used by
  every suspend/deactivate/override/run-job action), `timestamp.tsx`
  (Kathmandu time + exact UTC on hover), `audit-history-link.tsx` (the
  "View audit history" quick-link embedded in Account/Workspace/
  Subscription/Payment detail pages).
- `src/mocks/handlers-admin-*.ts` — one per resource, all registered in the
  same `src/mocks/handlers.ts` aggregator and the same MSW worker as the
  tenant app (not a second mock setup). `admin-billing-store.ts` is the one
  cross-resource exception: Workspaces, Subscriptions, and Payments are
  generated together from the same seeded Accounts in one pass
  (`fixtures/admin-billing.ts`) so the three stay consistent with each
  other instead of drifting as three independent seeds.
- `src/api/admin-types.ts` — hand-written types for the admin API (no
  generated client exists for it yet — orval only targets the tenant spec).

## Permission model

`useAdminPermissions()` (`features/admin-permissions/use-admin-permissions.ts`)
reads `permissions: string[]` directly off `GET /admin/v1/auth/me` — the
real backend returns this now (`admin-backend-gaps.md` gap #1, closed).
SUPER_ADMIN's wildcard grant reports as a single `"*:*"` entry rather than
every permission enumerated. `features/admin-permissions/matrix.ts`'s
`BASE_MATRIX` mirrors `server/scripts/seed-admin-rbac.ts`'s seed exactly,
but is only the **mock layer's** source of truth now (what the mock `/me`
handler computes its response from) — not a permanent client-side copy,
since the real backend is authoritative. `groupPermissionsByResource()`,
`resourceLabel()`, and `actionLabel()` turn a flat permission list into the
grouped, human-readable form used in My Account, the invite dialog's live
preview, and the change-role before→after diff.

Every sensitive mutation (suspend, deactivate, override, run-job, …) is
reason-required (`ReasonConfirmDialog`, 10-character minimum) and writes to
the admin audit log (`appendAdminAuditLog`, `handlers-admin-audit.ts`) —
`before`/`after` are redacted server-side (mock mirrors the real backend's
own `@AdminAuditTarget` interceptor) for any field whose key matches
`/password|secret|token|mfa|otp|refreshtoken/i`. Self-protection rules
(an admin can't change their own role or deactivate themselves; the last
active SUPER_ADMIN can't be demoted or deactivated) are enforced **inside
the mock handlers themselves**, not just hidden in the UI — defense in
depth, matching how the real backend is expected to guard the same cases.

## How to add a page

Same shape as the tenant app's own "how to add a page" (see
`docs/frontend-overview.md`), with two admin-specific additions: gate the
nav entry in `components/admin/nav-config.ts` by the right `resource`
string (it controls both sidebar visibility and `useAdminPermissions()`'s
`can()`/`canAny()` checks), and if the new page is reachable from the
sidebar, set `prefetch: false` on its nav item if the page pulls in
something heavy (see "Performance notes" below) that the rest of the admin
panel shouldn't pay for on every load.

## Performance notes

Next's `<Link>` prefetches every in-viewport link's route by default, and
the whole admin sidebar is in view on every admin page — so every nav
target's chunk was loading on every page, not just the one being visited.
Dashboard pulls in Recharts (~450KB uncompressed); its nav item now sets
`prefetch: false` so the other ~40 admin pages don't pay for a chart
library they never render (verified via a real network trace: Accounts
dropped from ~2.66MB to ~2.19MB of JS on load). Apply the same `prefetch:
false` to any future nav item whose page pulls in something similarly
heavy that most admin pages don't need.

**Deployment requirement**: `NEXT_PUBLIC_ADMIN_HOST` must be set for any
production build. There is no fail-open path — `next.config.ts` refuses to
produce a production build at all if it's unset (same pattern as the
mock-safety guard that already blocks shipping `NEXT_PUBLIC_API_MOCKING=enabled`
to production), rather than silently shipping a build with no host
restriction on `/admin/**`.

## Account recovery

There is **no self-service "forgot password" for admin accounts** — this is
a deliberate decision, not a missing feature. The real backend has no
password-reset-email flow for `platform_admins` at all, and this panel
doesn't add one. Rationale:

- Admin accounts are a small, known set, created only via another admin's
  invite — there's always a human on the other end who can act.
- A password-reset-by-email flow for an internal admin tool is itself an
  attack surface (another inbox to compromise) that a handful of
  trusted operators don't need.
- Lockout already resolves itself (15-minute cooldown,
  `handlers-admin-auth.ts`); what has no self-service path is a genuinely
  **lost** password or a lost authenticator app.

**The actual recovery path**: a SUPER_ADMIN resets the affected admin's
access directly — reactivating a deactivated account, or triggering a
fresh invite/MFA reset so the admin can set a new password and re-enroll
their authenticator — from the Admins page (Phase 4). The login page
reflects this: "Forgot password? Contact a super admin," not a reset-link
form.
