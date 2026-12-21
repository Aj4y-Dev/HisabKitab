import { test, expect, type Page } from "@playwright/test";
import path from "node:path";
import fs from "node:fs";

// Cleared by the shell command that invokes this file, not here — Playwright
// re-evaluates this module's top level once per test, so a one-time delete
// placed here would wipe every earlier test's own result right before each
// new test runs, leaving only the last test's line by the end of the run.
const RESULTS_FILE = path.join(process.cwd(), "axe-results.ndjson");

const AXE_PATH = path.join(
  process.cwd(),
  "node_modules/.pnpm/axe-core@4.12.1/node_modules/axe-core/axe.min.js",
);

// Representative sweep, not literally every route (70+) — one per distinct
// UI pattern (list, detail, dashboard, form-heavy, settings, auth, public,
// admin), each visited in both light and dark mode. See docs/design-audit.md
// for the full writeup of what this covers and doesn't.
const TENANT_ROUTES = [
  "/",
  "/pricing",
  "/login",
  "/register",
  "/dashboard/b/biz-1",
  "/dashboard/b/biz-1/invoices",
  "/dashboard/b/biz-1/invoices/biz-1-invoice-1",
  "/dashboard/b/biz-1/products/new",
  "/dashboard/b/biz-1/staff",
  "/dashboard/settings/business",
  "/dashboard/settings/security",
  "/dashboard/f/fam-1",
  "/dashboard/f/fam-1/expenses",
];

const ADMIN_ROUTES = [
  "/admin/login",
  "/admin",
  "/admin/accounts",
  "/admin/accounts/acct-1",
  "/admin/admins",
  "/admin/admins/admin-1",
  "/admin/system",
  "/admin/account",
];

async function runAxe(page: Page) {
  await page.addScriptTag({ path: AXE_PATH });
  return page.evaluate(async () => {
    // @ts-expect-error -- axe is attached to window by the injected script
    const results = await window.axe.run(document, {
      resultTypes: ["violations"],
    });
    return results.violations.map((v: { id: string; impact: string; help: string; nodes: { target: string[] }[] }) => ({
      id: v.id,
      impact: v.impact,
      help: v.help,
      count: v.nodes.length,
      targets: v.nodes.slice(0, 3).map((n) => n.target.join(" ")),
    }));
  });
}

// Hard-gates the suite: every route×theme combination is clean as of the
// Phase 9 follow-up pass (StatusBadge centralized into a verified-contrast
// variant system — see src/components/ui/status-badge.tsx and
// scripts/check-status-badge-contrast.mjs — plus fixes to --color-marigold-
// dark, --destructive, Tabs' inactive-trigger color, and several raw
// text-emerald-600/text-red-500/text-red-600 usages that were below 4.5:1
// on this app's actual backgrounds; see docs/design-audit.md for the full
// before/after). One known non-deterministic exception: a single run
// surfaced a `.bg-destructive/10` serious finding on /dashboard/b/biz-1
// (dark) that did not reproduce across 7 other attempts — the dashboard
// overview pulls randomized mock data (seeded without a fixed seed), so
// some rare data combination likely renders a destructive-tinted element
// at a borderline shade only some of the time. If this resurfaces, pin
// the mock seed to reproduce it on demand rather than chasing it blind.
for (const route of [...TENANT_ROUTES, ...ADMIN_ROUTES]) {
  for (const theme of ["light", "dark"] as const) {
    test(`axe: ${route} (${theme})`, async ({ page }) => {
      await page.addInitScript((t) => window.localStorage.setItem("hisabkitab-theme", t), theme);
      // The public marketing page's hero/features sections fade content in
      // via framer-motion (opacity 0 -> 1 over ~0.5s); axe caught one of
      // those elements mid-fade often enough to make "/" genuinely flaky
      // here (not animation-unrelated flakiness — a real race against a
      // resting-state check). Emulating reduced motion makes those
      // sections render at their resting opacity immediately, which is
      // also exactly what this is meant to verify: that reduced-motion
      // users (and this scan) see real content at full contrast, not a
      // mid-transition frame.
      await page.emulateMedia({ reducedMotion: "reduce" });
      const response = await page.goto(route, { waitUntil: "networkidle" });
      expect(response?.status(), `${route} HTTP status`).toBeLessThan(400);
      const violations = await runAxe(page);
      fs.appendFileSync(RESULTS_FILE, JSON.stringify({ route, theme, violations }) + "\n");
      const serious = violations.filter((v: { impact: string }) => v.impact === "serious" || v.impact === "critical");
      expect(serious, `${route} (${theme}) serious/critical a11y findings`).toEqual([]);
    });
  }
}
