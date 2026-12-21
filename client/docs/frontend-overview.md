# Frontend overview (tenant app)

This is the tenant-facing side of `client/` — business (khata/POS-style) and
family budgeting workspaces for the same account. The admin panel lives in
the same app at `src/app/admin/**`; see `docs/admin-overview.md` for that
half. This doc covers structure, data flow, the mock system, and the
conventions a new page or feature should follow.

## Structure

- `src/app/**` — Next.js App Router routes. Route groups: `(site)` (public
  marketing — home, pricing, contact), `(auth)` (everything behind login —
  `dashboard/b/[businessId]/**` for business workspaces, `dashboard/f/[familyId]/**`
  for family workspaces, `dashboard/settings/**` for account-level settings,
  `onboarding/**`), plus top-level public auth pages (`login`, `register`,
  `forgot-password`, `reset-password`, `invite/[token]`), billing redirect
  pages, and `print/**` (separate, chrome-less layouts for printable
  invoices/receipts/statements/reports).
- `src/features/**` — one folder per domain (`invoices`, `customers`,
  `products`, `family-expenses`, `billing`, `settings`, …), each typically
  holding `hooks.ts` (React Query hooks wrapping the generated API client)
  and `components/*.tsx` (forms, dialogs, row renderers specific to that
  domain). A page under `src/app/**` composes these rather than owning
  fetch logic itself.
- `src/components/ui/**` — the shared design-system primitives (Button,
  DataTable, Dialog, Select, Card, StatusBadge, EmptyState, PageHeader,
  Toast, …). Every page uses these instead of ad hoc markup — see
  "Consistency" below.
- `src/components/dashboard/**` — the business/family dashboard shell
  (Sidebar, Topbar, WorkspaceBanners, command palette, notifications
  dropdown, auth guard).
- `src/components/auth/**`, `src/components/home/**` — the auth-flow chrome
  (BrandPanel/AuthCard split layout) and marketing-site sections.
- `src/api/**` — `generated/**` is orval output (never hand-edited — see
  "Regenerating the API client" below); `manual-types.ts` holds types for
  real endpoints the generated client doesn't yet cover correctly (a
  documented client-generation gap, not a backend one — see
  `docs/backend-gaps.md`); `admin-types.ts` is the admin panel's equivalent;
  `axios-instance.ts` is the shared `customInstance` every hook calls
  through (token attach + refresh-on-401 + redirect-to-login on refresh
  failure); `errors.ts` normalizes error responses into
  `getErrorMessage`/`getErrorFields`/`getErrorStatus`/`getErrorCode` helpers
  used everywhere instead of parsing `err.response.data` ad hoc.
- `src/mocks/**` — the whole mock backend (see below).
- `src/lib/**` — cross-cutting client state: `auth-context.tsx` (tenant
  session), `workspace-context.tsx` (active business/family + switcher),
  `query-provider.tsx`, `guarded-navigation.tsx` (unsaved-changes
  confirm-on-navigate), `pending-upgrade.ts` (a plan picked on Pricing
  while signed out, carried through registration).
- `src/utils/**` — `format.ts` (NPR currency, dates, misc), `nepali-date.ts`
  (AD↔BS conversion), `csv.ts` (client-side CSV export).

## Data flow

Every domain follows the same shape: a generated or hand-written React
Query hook in `features/<domain>/hooks.ts` → `customInstance` (attaches the
bearer token, retries once through `/auth/refresh` on a 401, otherwise
redirects to `/login?redirect=<path>`) → MSW intercepts in mock mode, or the
real API in a real build. Mutations invalidate the relevant query keys
rather than manually patching cache. Pages never call `fetch`/`axios`
directly — always through a hook.

Real vs. mocked is controlled entirely by `NEXT_PUBLIC_API_MOCKING`
(`enabled`/`disabled`) and `NEXT_PUBLIC_API_URL`; no code branches on it
directly — `src/instrumentation-client.ts` either starts the MSW worker or
doesn't, and `TENANT_API_BASE`/`ADMIN_API_BASE` (`src/mocks/api-base.ts`)
resolve to the same origin either way.

## Mock system

- **Handlers**: `src/mocks/handlers.ts` aggregates every `handlers-*.ts`
  file plus every orval-generated `*.msw.ts`. Every handler matches an
  absolute `TENANT_API_BASE`/`ADMIN_API_BASE` origin, never a bare `"*/path"`
  wildcard — a regression test in `tests/route-check.spec.ts` ("Mock
  handler hygiene") fails the suite if a bare wildcard or a duplicate
  method+path registration ever comes back. `scripts/patch-generated-mocks.mjs`
  re-anchors orval's own output to this rule automatically after every
  `pnpm run api:generate`, so regenerating the client can't silently
  reintroduce it.
- **Persistence**: stateful mock data lives in `window.localStorage`
  (`src/mocks/mock-db.ts`'s `loadJSON`/`debouncedSave`), seeded once per
  key and persisted immediately on creation (not just on first mutation) so
  two page loads with no mutation between them see the same data. The
  scenario toolbar's "Reset mock data" clears every key and reloads.
- **Scenarios**: a dev-only toolbar (`src/mocks/scenario-toolbar.tsx`,
  gated out of production by `src/mocks/scenario-toolbar-gate.tsx`) toggles
  a global scenario — `normal`, `empty` (every list returns zero rows),
  `errors` (every mutating/listing call fails), `slow` (artificial latency)
  — plus an independent family-role toggle (owner/adult/child, for privacy
  testing) and, on `/admin/**`, an admin-role toggle. See
  `docs/mock-scenarios.md` for the full list and `src/mocks/scenario.ts`.
- **Sentinels**: specific input values trigger specific mock branches
  without needing the scenario toggle — e.g. registering with an email
  containing `taken@` or phone `9800000000` simulates an already-registered
  conflict, `deleted@` simulates a soft-deleted account
  (`src/mocks/handlers.ts`'s `authHandlers()`). Each sentinel is documented
  as a comment at its handler.
- **Fixtures**: `src/mocks/fixtures/**` builds the seed data (accounts,
  businesses, families, invoices, …), usually with a few indices pinned to
  specific states (a particular invoice overdue, a particular payment
  failed) so Playwright tests can reference them directly instead of
  searching for "some row in some state."
- **Safety guard**: `next.config.ts` throws at build time if
  `NODE_ENV=production` and `NEXT_PUBLIC_API_MOCKING=enabled` unless
  `ALLOW_MOCK_PREVIEW=true` is also set — a real production build can never
  silently ship the mock session, the MSW worker, or fixture data.

## Permission and privacy model

- **Business/family staff permissions**: `features/permissions/use-permissions.ts`'s
  `usePermissions(workspaceId)` returns `can(resource, action)`, combining
  the signed-in staff member's role with a fetched permission catalog.
  Fails closed (no permission) until that catalog has loaded. UI-only
  gating — the real backend's own `PermissionGuard` is the actual
  enforcement; hiding/disabling here is defense-in-depth, not the boundary.
- **Family privacy**: a family member's role (`owner`/`adult`/`child`)
  changes what's visible, not just what's editable — a child never sees
  other members' individual balances, security events, or the Members
  page's financial detail. `src/mocks/family-privacy.ts` centralizes the
  mock-side filtering so every family list/detail/search endpoint applies
  the same rule instead of each handler reimplementing it. The dev
  family-role toggle exists specifically so this is testable without
  switching real accounts.

## Print views

`src/app/print/**` is a separate route tree with its own minimal layout (no
sidebar/topbar) for anything meant to be printed or saved as a PDF:
invoices (A4 and receipt-width), customer/supplier statements, reports, and
standalone payment receipts. These pages fetch the same data as their
in-app counterparts but render a print-optimized layout; `window.print()`
is triggered from a button, not automatically on load.

## Consistency conventions

These are established, load-bearing patterns — a new page should reuse
them rather than inventing a local equivalent:

- **Lists** → `DataTable` (`components/ui/data-table.tsx`): sorting,
  pagination, row actions dropdown, a `renderCard` prop for the mobile
  card layout, built-in empty/loading/error states.
- **Forms** → react-hook-form + zod (`zodResolver`), `FormField`/the
  settings `SettingsRow` pattern for label/input association, submit button
  disabled while pending.
- **Destructive/sensitive actions** → a named confirm dialog
  (`components/ui/confirm-dialog.tsx` for a simple yes/no, a per-feature
  reason-collecting dialog where the backend expects one) — never a bare
  `window.confirm`. Buttons are labeled with the action itself ("Delete
  invoice", not "OK").
- **Money** → `utils/format.ts`'s `formatNPR`, never a raw template string.
- **Dates** → AD alongside BS (Bikram Sambat) wherever a date is
  user-facing in the tenant app, via `utils/nepali-date.ts`; admin pages
  instead show Kathmandu time with the exact UTC instant on hover
  (`components/admin/timestamp.tsx`) since admin audiences aren't
  necessarily Nepal-local.
- **Empty/error/loading states** → `EmptyState`, `ErrorState`,
  `DetailSkeleton`/`CardsSkeleton` — never a bare "Loading…" string or a
  silently blank panel.
- **Toasts** → `useToast()`, short and specific ("Invoice sent." not
  "Success!"), error toasts describe what happened and how to recover, not
  just "Something went wrong."

## How to add a page

1. Create `src/app/(auth)/dashboard/.../page.tsx` (or the family/admin
   equivalent). Mark it `"use client"` unless it's genuinely static.
2. Put fetch/mutate logic in a `features/<domain>/hooks.ts` hook, not in
   the page component.
3. Compose the page from `components/ui/**` primitives — `PageHeader` for
   the title/actions row, `DataTable` for a list, the shared dialogs for
   actions.
4. Add the route to the relevant sidebar (`components/dashboard/nav-config.ts`
   or `components/admin/nav-config.ts`), gated by `resource` if it needs a
   permission check.
5. Add a mock handler if the endpoint doesn't exist yet (`src/mocks/handlers-<domain>.ts`,
   registered in `handlers.ts`), matching `TENANT_API_BASE`/`ADMIN_API_BASE`
   — never a bare wildcard.
6. Add it to `tests/route-check.spec.ts`'s relevant describe block (page
   loads cleanly, any role-gating, any new interactive flow).

## Regenerating the API client

```
pnpm run api:fetch-spec     # pulls the latest OpenAPI spec from the real backend
pnpm run api:sanitize-spec  # fixes the spec's own orval-unfriendly quirks
pnpm run api:generate       # runs orval, then scripts/patch-generated-mocks.mjs
```

The third step's post-processing is required, not optional — orval's own
MSW generator has no config option to anchor paths to an absolute origin,
so without it every regenerated `*.msw.ts` would reintroduce the bare
`"*/path"` wildcard bug the hygiene test guards against. Never hand-edit
anything under `src/api/generated/**`; it will be overwritten.
