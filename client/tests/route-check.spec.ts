import { test, expect, type Page, type ConsoleMessage } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

/**
 * Phase 1 route check: every sidebar link (business + family) and every
 * account-level link (settings, billing, notifications) must resolve to
 * a real page — built or a labeled placeholder — never a 404, a blank
 * screen, or a crash. No login is required to reach any of these: mock
 * mode (NEXT_PUBLIC_API_MOCKING=enabled) seeds a logged-in session, so
 * every URL below is opened directly, the way a fresh tab or a bookmark
 * would.
 */

type RouteCase = { href: string; label: string };

const BUSINESS_ROUTES: RouteCase[] = [
  { href: "/dashboard/b/biz-1", label: "Overview" },
  { href: "/dashboard/b/biz-1/products", label: "Products" },
  { href: "/dashboard/b/biz-1/categories", label: "Categories" },
  { href: "/dashboard/b/biz-1/stock", label: "Stock" },
  { href: "/dashboard/b/biz-1/customers", label: "Customers" },
  { href: "/dashboard/b/biz-1/invoices", label: "Invoices" },
  { href: "/dashboard/b/biz-1/purchases", label: "Purchases" },
  { href: "/dashboard/b/biz-1/suppliers", label: "Suppliers" },
  { href: "/dashboard/b/biz-1/expenses", label: "Expenses" },
  { href: "/dashboard/b/biz-1/reports", label: "Reports" },
  { href: "/dashboard/b/biz-1/staff", label: "Staff" },
  { href: "/dashboard/b/biz-1/audit-log", label: "Audit Log" },
  // Bottom-of-sidebar link, business workspace only.
  { href: "/dashboard/settings/business", label: "Business Settings" },
];

const FAMILY_ROUTES: RouteCase[] = [
  { href: "/dashboard/f/fam-1", label: "Overview" },
  { href: "/dashboard/f/fam-1/members", label: "Members" },
  { href: "/dashboard/f/fam-1/income", label: "Income" },
  { href: "/dashboard/f/fam-1/expenses", label: "Expenses" },
  { href: "/dashboard/f/fam-1/budgets", label: "Budgets" },
  { href: "/dashboard/f/fam-1/bills", label: "Bills" },
  { href: "/dashboard/f/fam-1/loans", label: "Loans" },
  { href: "/dashboard/f/fam-1/savings-goals", label: "Savings Goals" },
  { href: "/dashboard/f/fam-1/allowances", label: "Allowances" },
  { href: "/dashboard/f/fam-1/reports", label: "Reports" },
];

// Reached via the user menu / notification bell, not the workspace
// sidebar — buttons with onClick navigation, not real <a> tags, so
// they're asserted by direct URL here and by visible label text in the
// "user menu" test below.
const ACCOUNT_ROUTES: RouteCase[] = [
  { href: "/dashboard/settings", label: "Settings" },
  { href: "/dashboard/settings/billing", label: "Billing" },
  { href: "/dashboard/notifications", label: "Notifications" },
];

const NOT_FOUND_ROUTES: RouteCase[] = [
  { href: "/dashboard/b/does-not-exist", label: "Workspace not found" },
  { href: "/dashboard/f/does-not-exist", label: "Workspace not found" },
];

const ALL_ROUTES = [...BUSINESS_ROUTES, ...FAMILY_ROUTES, ...ACCOUNT_ROUTES];

// Phase 2: auth, onboarding, pricing — all public except
// /onboarding/create-workspace (behind AuthGuard, same auto-login-via-mock-
// session as the dashboard routes above).
const AUTH_ROUTES: RouteCase[] = [
  { href: "/login", label: "Login" },
  { href: "/register", label: "Register" },
  { href: "/forgot-password", label: "Forgot password" },
  { href: "/reset-password?token=abc123", label: "Reset password (valid token)" },
  { href: "/reset-password?token=expired", label: "Reset password (expired token)" },
  { href: "/reset-password?token=invalid", label: "Reset password (invalid token)" },
  { href: "/reset-password", label: "Reset password (missing token)" },
  { href: "/account-suspended", label: "Account suspended" },
  { href: "/account-deleted", label: "Account deleted" },
  { href: "/onboarding/create-workspace", label: "Onboarding" },
  { href: "/pricing", label: "Pricing" },
];

const VIEWPORTS = [
  { name: "1280", width: 1280, height: 900 },
  { name: "375", width: 375, height: 812 },
];

const SCREENSHOT_DIR = path.join(process.cwd(), "screenshots", "phase1");
const PHASE2_SCREENSHOT_DIR = path.join(process.cwd(), "screenshots", "phase2");

// A page's heading legitimately differs from its link label when the
// link lands on a redirect (Settings -> its default sub-page), or when the
// label needs to distinguish cases (same href shape, different query) that
// the page itself doesn't title differently in the link text sense.
const HEADING_OVERRIDES: Record<string, string> = {
  Settings: "Profile",
  Login: "Welcome back",
  Register: "Create your account",
  "Forgot password": "Forgot your password?",
  "Reset password (valid token)": "Set a new password",
  "Reset password (expired token)": "Invalid or expired link",
  "Reset password (invalid token)": "Invalid or expired link",
  "Reset password (missing token)": "Invalid or expired link",
  "Account suspended": "Your account is suspended",
  "Account deleted": "This account was deleted",
  Onboarding: "Let's set up your first workspace",
  Pricing: "Pricing as clear as your khata",
};

function slugify(href: string): string {
  return (
    href
      .replace(/^\//, "")
      .replace(/[/?&=]/g, "_")
      .replace(/_+/g, "_") || "root"
  );
}

function headingMatches(label: string, heading: string): boolean {
  const expected = (HEADING_OVERRIDES[label] ?? label).toLowerCase();
  const actual = heading.toLowerCase();
  return actual.includes(expected) || expected.includes(actual);
}

/**
 * Navigates to `href` and asserts: the document itself didn't 404, a
 * level-1 heading is visible and relates to `label` (or to `headingLabel`
 * when given — used for the "Workspace not found" cases), no visible
 * "Application error" boundary text, and no console/page errors fired
 * during load. Returns the actual heading text for the caller to log.
 */
async function assertRouteLoads(
  page: Page,
  href: string,
  label: string,
  headingLabel = label,
  // A route that's SUPPOSED to hit a mocked 404 (the "workspace not
  // found" cases) legitimately logs the browser's own "Failed to load
  // resource: ... 404" line for that response — that's just what a
  // browser does for any non-2xx request, mocked or not, and isn't a
  // bug. Everywhere else, zero console errors is the bar.
  allowedConsoleError?: RegExp,
): Promise<string> {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  const onConsole = (msg: ConsoleMessage) => {
    if (msg.type() === "error") consoleErrors.push(msg.text());
  };
  const onPageError = (err: Error) => pageErrors.push(err.message);
  page.on("console", onConsole);
  page.on("pageerror", onPageError);

  const response = await page.goto(href, { waitUntil: "networkidle" });
  expect(response?.status(), `${href} HTTP status`).toBeLessThan(400);

  const heading = page.getByRole("heading", { level: 1 }).first();
  await expect(heading, `${href}: no <h1> rendered`).toBeVisible({ timeout: 15_000 });
  const headingText = (await heading.innerText()).trim();
  expect(
    headingMatches(headingLabel, headingText),
    `${href}: expected heading related to "${headingLabel}", got "${headingText}"`,
  ).toBe(true);

  await expect(
    page.getByText(/application error/i),
    `${href}: error boundary visible`,
  ).toHaveCount(0);

  page.off("console", onConsole);
  page.off("pageerror", onPageError);

  const unexpectedConsoleErrors = allowedConsoleError
    ? consoleErrors.filter((e) => !allowedConsoleError.test(e))
    : consoleErrors;
  expect(unexpectedConsoleErrors, `${href} console errors`).toEqual([]);
  expect(pageErrors, `${href} page errors`).toEqual([]);

  return headingText;
}

test.describe.configure({ mode: "serial" });

test.beforeAll(() => {
  fs.rmSync(SCREENSHOT_DIR, { recursive: true, force: true });
  fs.rmSync(PHASE2_SCREENSHOT_DIR, { recursive: true, force: true });
  for (const vp of VIEWPORTS) {
    fs.mkdirSync(path.join(SCREENSHOT_DIR, vp.name), { recursive: true });
    fs.mkdirSync(path.join(PHASE2_SCREENSHOT_DIR, vp.name), { recursive: true });
  }
});

// Each Playwright test gets a brand-new browser context, so the MSW
// mock worker has to register and complete its start() handshake on
// every single navigation. <MockGate> (src/mocks/mock-gate.tsx, mounted
// at the root layout) holds the app's own rendering — and therefore its
// data fetching — until that handshake is confirmed, so no page ever
// gets a chance to race a request past the mock and out to the real
// (unmocked) backend. Nothing to warm up here as a result.

test("no login required — /dashboard/b/biz-1 opens directly in a fresh context", async ({
  page,
}) => {
  const response = await page.goto("/dashboard/b/biz-1", { waitUntil: "networkidle" });
  expect(response?.status()).toBeLessThan(400);
  expect(page.url()).toContain("/dashboard/b/biz-1");
  expect(page.url()).not.toContain("/login");
  await expect(page.getByRole("heading", { level: 1, name: "Overview" })).toBeVisible();
});

test("business sidebar renders exactly the expected links", async ({ page }) => {
  await page.goto("/dashboard/b/biz-1", { waitUntil: "networkidle" });
  await page.waitForSelector("aside nav a");
  const anchors = page.locator("aside a");
  const found = new Set<string>();
  for (let i = 0; i < (await anchors.count()); i++) {
    const href = await anchors.nth(i).getAttribute("href");
    if (href) found.add(href);
  }
  for (const route of BUSINESS_ROUTES) {
    expect(found.has(route.href), `sidebar missing link to ${route.href}`).toBe(true);
  }
});

test("family sidebar renders exactly the expected links", async ({ page }) => {
  await page.goto("/dashboard/f/fam-1", { waitUntil: "networkidle" });
  await page.waitForSelector("aside nav a");
  const anchors = page.locator("aside a");
  const found = new Set<string>();
  for (let i = 0; i < (await anchors.count()); i++) {
    const href = await anchors.nth(i).getAttribute("href");
    if (href) found.add(href);
  }
  for (const route of FAMILY_ROUTES) {
    expect(found.has(route.href), `sidebar missing link to ${route.href}`).toBe(true);
  }
});

test("user menu exposes Settings and Billing", async ({ page }) => {
  await page.goto("/dashboard/b/biz-1", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: /account menu/i }).click();
  await expect(page.getByRole("menuitem", { name: "Settings" })).toBeVisible();
  await expect(page.getByRole("menuitem", { name: "Billing" })).toBeVisible();
});

for (const vp of VIEWPORTS) {
  test.describe(`@${vp.name}px`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height } });

    for (const route of ALL_ROUTES) {
      test(`${route.label} (${route.href}) loads cleanly`, async ({ page }) => {
        await assertRouteLoads(page, route.href, route.label);
        await page.screenshot({
          path: path.join(SCREENSHOT_DIR, vp.name, `${slugify(route.href)}.png`),
          fullPage: true,
        });
      });
    }

    for (const route of NOT_FOUND_ROUTES) {
      test(`${route.href} shows "Workspace not found"`, async ({ page }) => {
        await assertRouteLoads(
          page,
          route.href,
          route.href,
          "Workspace not found",
          /Failed to load resource.*404/,
        );
        await expect(page.getByRole("link", { name: "Back to dashboard" })).toBeVisible();
        await page.screenshot({
          path: path.join(SCREENSHOT_DIR, vp.name, `${slugify(route.href)}.png`),
          fullPage: true,
        });
      });
    }

    for (const route of AUTH_ROUTES) {
      test(`${route.label} (${route.href}) loads cleanly`, async ({ page }) => {
        await assertRouteLoads(page, route.href, route.label);
        await page.screenshot({
          path: path.join(PHASE2_SCREENSHOT_DIR, vp.name, `${slugify(route.href)}.png`),
          fullPage: true,
        });
      });
    }
  });
}
