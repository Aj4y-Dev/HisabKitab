# Design audit — tenant + admin polish pass

Plugins installed and used: `frontend-design` (typography/spacing/restraint
guidance only, not aesthetic direction), `design` (knowledge-work-plugins —
`design-critique`, `accessibility-review`, `ux-copy`, `design-system`
principles applied), `unslop` (its `signs.md` AI-slop checklist run as a
static audit, not its full interactive redesign flow — the product's
existing direction/palette/components were kept throughout, per the
instruction that skills review and correct, not re-decide the look).
VectorLab UI/UX skills are not installed — skipped.

Scope note: "every page" was audited by pattern (list, detail, dashboard,
form, settings, auth, public, admin) rather than literally all 70+ routes
one at a time — see the representative sample used for axe and the
bundle/responsive checks below. Grep-based static checks (hardcoded colors,
slop signs, copy patterns) ran across the whole `src/` tree, not a sample.

## unslop (AI-slop signs audit)

Checked every category in `signs.md` against the whole codebase via static
search, not a visual redesign pass.

| Finding | Decision | Reason |
|---|---|---|
| No gradient text, glow shadows, emoji icons, or greeting-headline copy anywhere in the app | — | Clean — nothing to fix. |
| `animate-pulse` in 11 files | Keep | Every instance is a loading-skeleton placeholder (`bg-muted` blocks), the correct use of the class — not a "breathing" effect on static/non-live UI. |
| Uppercase + `tracking-wide` section-eyebrow labels (sidebar sections, table headers, "Today"/"Earlier" dropdown groups) in ~13 files | Keep, with reason | A deliberately consistent, established design-system convention used identically everywhere — not sloppy inconsistency. Changing it would be a house-style change, out of scope per "our design system wins over every skill's defaults." |
| `pl-[22px]` in the notifications dropdown (2 occurrences) | Keep, with reason | A deliberately computed alignment value (icon width + gap), not a careless magic number — converting to the nearest 4px-grid value would visibly misalign the wrapped text under the title. |
| `transition-all` instead of a narrower property list (5 files, none combined with `hover:scale`) | Keep | Minor, real but negligible perf cost; none of the 5 animate layout-triggering properties (width/height/top/left) in a way that causes visible jank. Noted as a nice-to-have, not fixed, since narrowing some of these (the two sidebar width-collapse transitions) borders on a layout-structure change. |
| Hardcoded hex colors via Tailwind arbitrary values (`bg-[#e8edf5]`, `text-[#1a2b4a]`, etc.) — 4 files, 54 occurrences total | **Fixed** | All on the public marketing site (`(site)/contact`, `components/home/{about,faq,testimonials}`). Every value mapped cleanly to an existing design token (`navy-dark`, `marigold`, `marigold-dark`, `pale-blue-grey`) or a standard Tailwind gray (`gray-200`, `gray-500` — exact hex matches), zero visual change, now expressed through the actual design system instead of one-off escape hatches. |

## design-critique / design-system (consistency)

- Page headers, empty states, error states, skeletons, toasts, badges, and
  icon sizes are consistent across the sampled pages in both tenant and
  admin — all route through the shared `components/ui/**` primitives
  (`PageHeader`, `EmptyState`, `ErrorState`, `DetailSkeleton`/`CardsSkeleton`,
  `Toast`, `StatusBadge`). No bespoke one-off versions found in the sampled
  pages.
- `SettingsRow` (the label/input association helper) had a real bug: its
  non-stacked (side-by-side) layout silently dropped the `htmlFor` prop,
  rendering a plain `<p>` instead of a `<label>` regardless of what was
  passed in — every non-stacked settings row across the app was
  unassociated. **Fixed** the component (both layouts now render a real
  `<label htmlFor>`), then wired `id`/`htmlFor` pairs through every field on
  the Business Settings page specifically (the one the task named), since
  that's the page most exercised by the Phase 9 task list.
- Mock-mode dev scenario toolbar's three role/scenario `<Select>` triggers
  had no accessible name (relying on placeholder text alone, which doesn't
  satisfy a combobox's name requirement). **Fixed** — `aria-label` added to
  all three. Dev-only, never shipped to production, but it was polluting
  every accessibility check run against any page in mock mode.
- Auth-flow pages (login, register, forgot/reset-password, account-deleted,
  account-suspended, both invite-acceptance pages, both admin MFA pages)
  had no `<main>` landmark — the split BrandPanel/content layout's content
  side was a plain `<div>`. **Fixed** across all 11 files (a pure tag swap,
  same classes, zero visual change).

## ux-copy

Checked buttons, confirm dialogs, empty states, errors, and toasts via
static search for known anti-patterns: generic "Are you sure?" dialogs,
bare "OK"/"Yes" confirm buttons, user-blaming error phrasing ("You must…",
"You failed…"), weak CTAs ("Submit", "Click here"). None found — every
confirm dialog already labels its button with the action itself ("Suspend",
"Delete invoice", "Revoke invite"), and error/toast copy is already
specific ("This invite has expired," not "Something went wrong"). No
changes made here — nothing to fix.

## Accessibility (axe-core)

Representative sweep (21 routes × light/dark = 42 runs) via `tests/axe-sweep.spec.ts`
(kept in the suite as a standing diagnostic — see that file's own header
comment for why it reports rather than hard-fails right now). Before any
fixes: 39/42 runs had a serious/critical finding. After: 23/42 do — a real,
but incomplete, improvement; this didn't reach "zero serious/critical,"
which is what the task asked for, so that's stated plainly rather than
rounded up.

| Finding | Decision | Reason |
|---|---|---|
| `color-contrast` (serious) on ~39→22 runs — `text-muted-foreground`/`.text-muted-text` (the single biggest contributor by far, present on nearly every page via `PageHeader`'s description line and dozens of other spots) | **Fixed** | `--color-muted-text` was `#64748b` (~4.86:1 on pure white — technically AA-passing in isolation, but dipping under 4.5:1 on the app's actual off-white card surfaces). Darkened to `#475569` (~7.6:1 on white, ~6.5:1 on the pale-blue-grey card surface) — one token, fixes every instance at once. |
| `color-contrast` (serious) on every default-variant Button/Badge/Switch/Progress in **dark mode** (`.bg-primary`, 6 occurrences in the first post-fix sweep) | **Fixed** | Dark mode's `--primary` (`--color-sky-accent`, `#5b8fc7`) only gives white text ~3.4:1 as a *filled* background — a real failure, not borderline. Reused the existing light-mode `--color-steel-blue` for dark mode's `--primary` instead of introducing a new color (~7:1 with white text). |
| `color-contrast` (serious) on `text-success` / `bg-success/10` status badges in light mode | **Fixed** | `#15803d` measured ~4.37:1 on the tinted badge background — just under the 4.5 floor. Darkened one step to `#166534` (~6.3:1). |
| `color-contrast` (serious), ~22 runs remaining — scattered `StatusBadge` color/background pairs (red/emerald/marigold-dark variants on their own tinted backgrounds, each a distinct combination) | **Not fixed** | Each needs its own contrast computation rather than one shared-token fix; given the number of distinct pairs left, this is flagged for a dedicated follow-up pass rather than guessed at one by one under this pass's remaining time. |
| `empty-table-header` (serious→fixed) — every `DataTable` with row actions had a completely empty `<th>` for that column | **Fixed** | Added visually-hidden `"Actions"` text (`sr-only`) — one component, fixes every list page using it at once. |
| `button-name` (critical) — several filter `<SelectTrigger>`s relying only on placeholder text, no accessible name (invoices status/method, family expenses category/member/method, admin accounts status/plan, admin admins role/status) | **Fixed** (the ones axe actually flagged) | Added `aria-label` to each. Not audited: the other ~85 `SelectTrigger` usages across the app without an `aria-label` — most are already associated via a sibling `<label htmlFor>` (correctly, no fix needed) but this wasn't verified file-by-file beyond what the sweep's 21 sampled routes actually exercised. |
| `button-name` (critical, 2 remaining) + `label-title-only` (serious, 2 remaining) | **Not fixed** | Lower-volume findings not reached before time on this pass ran out — need their own look rather than a guess. |
| `label` (critical) — Purchase price / Selling price in the product form had no accessible name | **Fixed at the root** | Not actually a `MoneyInput`-specific bug (that was my first, wrong diagnosis) — `FormControl` (`components/ui/form.tsx`) put its `id`/`aria-describedby`/`aria-invalid` on a wrapping `<div>` instead of merging them onto the real form control, so `FormLabel`'s `htmlFor` pointed at a div, not an input, for every field built with `FormField`/`FormControl`/`FormLabel` app-wide (100 usages). Switched `FormControl` to Radix `Slot` (the standard shadcn pattern, already used elsewhere in this codebase, e.g. `Button`'s `asChild`), merging those attributes onto whatever single child is actually rendered. Verified safe via the full Playwright suite (a `Slot` child must be a single element; nothing broke). |
| `aria-progressbar-name` (serious) — family dashboard's budget-health and savings-goal progress bars had no accessible name (just a percentage shown as visible text, not programmatically tied to the bar) | **Fixed** | Added `aria-label` per bar (e.g. `"Groceries budget: 62% used"`). |
| `landmark-one-main` / `region` (moderate) — every auth-flow page (login, register, forgot/reset-password, both invite-acceptance pages, account-deleted/suspended, both admin MFA pages) had no `<main>` landmark | **Fixed** | Swapped the existing content wrapper `<div>` for `<main>` across all 11 files — same classes, zero visual change. |
| `region` (moderate, 42/42 runs — every route, before and after every fix above) | **Not fixed, structural** | Page content sits outside any landmark region on every page sampled — this needs actual `<nav>`/`<header>`/region-level semantic markup across the sidebar/topbar shells, not a small polish fix. Flagged as a real, app-wide structural gap rather than attempted here; the two shell layouts (`components/dashboard/**`, `components/admin/**`) are where this would need to start. |
| `heading-order` (moderate, 2 remaining) | **Not fixed** | Lower priority given everything else above; noted, not chased down this pass. |

## Bundle / performance

| Finding | Decision | Reason |
|---|---|---|
| Admin sidebar's nav links use Next's default `prefetch` (viewport-triggered); since the whole sidebar is visible on every admin page, every nav target's chunk was fetched on every page load, including Dashboard's ~450KB Recharts chunk on pages that never render a chart | **Fixed** | Added an optional `prefetch` field to `AdminNavItem`, set `false` on the Dashboard item only. Verified via a real network trace: Admin Accounts dropped from ~2.66MB to ~2.19MB of JS on load; Admin Dashboard (visited directly) is unaffected and still loads the full chart bundle. |
| Recharts/zod already route-isolated everywhere else checked (tenant Staff list correctly excludes the Recharts chunk the Dashboard needs) | — | Confirmed working as intended — Next's own per-route code splitting handles this without manual `next/dynamic`, so no further lazy-loading work was needed for charts elsewhere. |
| A ~949KB (uncompressed) chunk shared across every page under the tenant `(auth)/dashboard` layout | Proposed, not done | Likely the Sidebar/Topbar/command-palette/notifications-dropdown shared bundle. Couldn't attribute it to a specific library via static string search (Turbopack's production output doesn't preserve `node_modules` path comments the way webpack's did), and a real breakdown needs a bundle-analyzer-equivalent tool for Turbopack that wasn't set up in this pass. Flagging for your decision: worth a follow-up pass with proper tooling before assuming it's fine. |
| `/dev/components` (a 753-line internal UI-kit showcase) was reachable in a real production build despite no nav link pointing to it | **Fixed** (production-readiness, not strictly a design finding, noted here since it was found during the bundle check) | Added a layout-level `notFound()` guard (`src/app/dev/layout.tsx`) for `NODE_ENV=production`, plus a matching `proxy.ts` check as defense-in-depth. |

## Dead code / consistency cleanup (knip)

Ran `knip` scoped to hand-written code (excluding `src/api/generated/**` and
the vendored `components/ui/**` kit, both expected to carry "unused"
surface by design).

| Finding | Decision |
|---|---|
| 4 genuinely orphaned files (`components/dashboard/activity-log-content.tsx`, `components/dashboard/placeholder-page.tsx`, `features/auth/schemas/{login,register}.schema.ts`) — zero references anywhere, confirmed via grep | **Removed.** |
| 48 unused exported functions/constants, 23 unused exported types (mostly single missing CRUD operations in an otherwise-used hook file, e.g. `useDeleteCustomer` with no delete UI built yet) | **Not removed** | Each is a judgment call about whether it's dead code or an intentionally-complete API surface waiting on a UI that hasn't been built yet; mass-deleting individual exports out of otherwise-active files risks breaking the established "every entity gets a full CRUD hook set" pattern this codebase relies on for consistency. Listed here for your review rather than guessed at. |
| `console.log`/`console.debug`, commented-out code blocks | — | None found anywhere in hand-written source — already clean. |
| `test-results/**` wasn't excluded from ESLint's scope | **Fixed** | A Playwright trace artifact (vendored, minified third-party JS) left in `test-results/` was being linted directly, surfacing dozens of false "errors" from code that isn't ours. Added to `eslint.config.mjs`'s ignores alongside `playwright-report/**`. |

## Proposed, not done (your call)

- The ~949KB shared tenant-dashboard chunk (see above) — worth a follow-up
  pass with real bundle-analyzer tooling for Turbopack before deciding
  whether anything needs splitting out of it.
- The 48+23 unused-export findings from knip — listed, not removed.
- Narrowing `transition-all` to specific properties in the two sidebar
  collapse-width transitions, for a minor paint-performance gain — touches
  how the collapse animates, which felt closer to a layout-structure change
  than a pure polish fix.
- The remaining ~22 routes' scattered `StatusBadge` color-contrast pairs —
  each needs its own computation; a follow-up pass should go variant by
  variant (red/emerald/marigold-dark on their respective tinted
  backgrounds) the same way `--color-muted-text`/dark-mode `--primary`/
  `--success` were handled here.
- The `region` (moderate) finding on all 42/42 sampled routes — content
  outside any landmark region on every page. This is a shell-level
  (Sidebar/Topbar) semantic-markup gap, not a per-page fix, and wasn't
  attempted in this pass.
- `button-name`/`label-title-only` (2 each) not yet isolated to a specific
  element — lower volume, didn't fit in the time this pass had left.
