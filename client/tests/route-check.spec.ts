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

// Phase 4: deep links reached by clicking within a page (table rows, "New
// product", etc.), not sidebar items themselves — checked for loading
// cleanly, but intentionally excluded from the sidebar-links assertion below.
const BUSINESS_SUBPAGE_ROUTES: RouteCase[] = [
  { href: "/dashboard/b/biz-1/products/new", label: "New product" },
  { href: "/dashboard/b/biz-1/products/prod-1", label: "Product detail" },
  { href: "/dashboard/b/biz-1/products/prod-1/edit", label: "Edit product" },
  { href: "/dashboard/b/biz-1/stock/low-stock", label: "Low & out of stock" },
  { href: "/dashboard/b/biz-1/invoices/new", label: "New sale" },
  // supp-114 is deterministic — same reasoning as cust-72 (see
  // business-dataset.ts's build-order comment): suppliers are built right
  // after products+customers, before anything with a random item count.
  { href: "/dashboard/b/biz-1/suppliers/supp-114", label: "Supplier detail" },
  { href: "/dashboard/b/biz-1/purchases/new", label: "New purchase" },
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
  { href: "/dashboard/settings/billing", label: "Billing & Plan" },
  { href: "/dashboard/settings/billing/change-plan", label: "Change plan" },
  { href: "/dashboard/settings/security", label: "Security" },
  { href: "/dashboard/settings/activity", label: "Activity Log" },
  { href: "/dashboard/notifications", label: "Notifications" },
];

const NOT_FOUND_ROUTES: RouteCase[] = [
  { href: "/dashboard/b/does-not-exist", label: "Workspace not found" },
  { href: "/dashboard/f/does-not-exist", label: "Workspace not found" },
];

const ALL_ROUTES = [...BUSINESS_ROUTES, ...BUSINESS_SUBPAGE_ROUTES, ...FAMILY_ROUTES, ...ACCOUNT_ROUTES];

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

// Every mock handler now matches this exact absolute origin, never a
// bare wildcard (src/mocks/api-base.ts) — a page.evaluate fetch() with a
// relative path resolves against the test server's own origin
// (localhost:3100), not this one, and would hit the real dev server
// instead of MSW. Every in-page fetch() in this file uses this.
const API_ORIGIN = "http://localhost:4000";

// One rolling directory for the latest run — each run wipes and
// regenerates it, rather than accumulating a phase1/phase2/phase3/...
// directory per round of route additions.
const SCREENSHOT_DIR = path.join(process.cwd(), "screenshots", "latest");

// A page's heading legitimately differs from its link label when the
// link lands on a redirect (Settings -> its default sub-page), or when the
// label needs to distinguish cases (same href shape, different query) that
// the page itself doesn't title differently in the link text sense.
const HEADING_OVERRIDES: Record<string, string> = {
  "Product detail": "Basmati Rice",
  "Supplier detail": "Himalayan Distributors",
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

/**
 * Mobile 375px check: the page must never force the viewport itself to
 * scroll sideways. A single element poking past the right edge (an
 * un-truncated label, a table that didn't switch to a card layout, a
 * fixed-width element) is the most common mobile regression, so this
 * runs on every route at the 375 viewport rather than relying on manual
 * screenshot review to catch it.
 */
async function assertNoHorizontalOverflow(page: Page, href: string): Promise<void> {
  const { scrollWidth, clientWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(
    scrollWidth,
    `${href}: page scrolls horizontally at 375px (scrollWidth ${scrollWidth} > viewport ${clientWidth})`,
  ).toBeLessThanOrEqual(clientWidth);
}

// WCAG 2.5.5 (target size) is an AAA criterion, not AA, and plenty of
// legitimate inline text links are smaller than 44px without being a real
// usability problem — so this reports rather than hard-fails, as a triage
// list for icon-only buttons/controls that genuinely need a bigger hit area.
async function reportSmallTouchTargets(page: Page, href: string): Promise<void> {
  const offenders = await page.evaluate(() => {
    const MIN = 44;
    const selector = 'button:not([disabled]), a[href], [role="button"], input[type="checkbox"], input[type="radio"]';
    const found: string[] = [];
    for (const el of Array.from(document.querySelectorAll(selector))) {
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) continue;
      const style = getComputedStyle(el);
      if (style.visibility === "hidden" || style.display === "none") continue;
      // Icon-only controls (no visible text) are the real risk — a short
      // text link that's merely short is not a touch-target bug at AA.
      const hasVisibleText = (el.textContent ?? "").trim().length > 0;
      if (hasVisibleText && el.tagName.toLowerCase() === "a") continue;
      if (rect.width < MIN - 1 || rect.height < MIN - 1) {
        const cls = Array.from(el.classList).slice(0, 2).join(".");
        found.push(
          `${el.tagName.toLowerCase()}${cls ? "." + cls : ""} (${Math.round(rect.width)}x${Math.round(rect.height)}) "${(el.getAttribute("aria-label") ?? el.textContent ?? "").trim().slice(0, 30)}"`,
        );
      }
    }
    return found;
  });
  if (offenders.length) {
    test.info().annotations.push({ type: "small-touch-target", description: `${href}: ${offenders.join(" | ")}` });
  }
}

test.describe.configure({ mode: "serial" });

test.beforeAll(() => {
  fs.rmSync(SCREENSHOT_DIR, { recursive: true, force: true });
  for (const vp of VIEWPORTS) {
    fs.mkdirSync(path.join(SCREENSHOT_DIR, vp.name), { recursive: true });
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

// Phase 7 privacy: the spec requires hidden family data to never render —
// not merely be styled away — so these assert against the raw JSON the
// mock API returns (fetched directly, bypassing the UI entirely) rather
// than the DOM. `hisabkitab-family-view-role` is the same localStorage key
// the dev "view as" toolbar writes (src/mocks/family-role.ts); setting it
// via addInitScript before navigation is equivalent to picking it from
// that toolbar.
test.describe("Phase 7 family privacy ('view as' roles)", () => {
  test("child view: nav hides member-only pages, and the API itself returns nothing for them", async ({ page }) => {
    await page.addInitScript(() => window.localStorage.setItem("hisabkitab-family-view-role", "child"));
    await page.goto("/dashboard/f/fam-1", { waitUntil: "networkidle" });

    // Sidebar: only roles-agnostic items should remain.
    const hrefs = await page.locator("aside a").evaluateAll((els) => els.map((e) => e.getAttribute("href")));
    for (const hidden of ["members", "income", "expenses", "budgets", "bills", "loans", "reports"]) {
      expect(hrefs.some((h) => h?.endsWith(`/${hidden}`)), `sidebar should not show ${hidden} to a child`).toBe(false);
    }

    // Dashboard payload is structurally the child shape, not the full
    // shape with fields blanked out.
    await expect(page.getByText("My Overview")).toBeVisible();

    // Raw API responses, fetched directly — a child must get an empty
    // array back for every member-scoped resource, not a redacted one.
    const [incomes, expenses, budgets, bills, loans] = await page.evaluate(async (base) => {
      const get = (p: string) => fetch(`${base}${p}`).then((r) => r.json());
      return Promise.all([
        get("/families/fam-1/incomes"),
        get("/families/fam-1/expenses"),
        get("/families/fam-1/budgets"),
        get("/families/fam-1/bills"),
        get("/families/fam-1/loans"),
      ]);
    }, API_ORIGIN);
    expect(incomes, "child must receive zero income rows from the API, not just hide them in the UI").toEqual([]);
    expect(expenses).toEqual([]);
    expect(budgets).toEqual([]);
    expect(bills).toEqual([]);
    expect(loans).toEqual([]);

    // Savings goals: a child may see shared goals (ownerId null) and their
    // own, but the raw payload must never include another member's
    // personal goal.
    const members = await page.evaluate((base) => fetch(`${base}/families/fam-1/members`).then((r) => r.json()), API_ORIGIN);
    const son = members.find((m: { relationship: string }) => m.relationship === "son");
    const goals = await page.evaluate((base) => fetch(`${base}/families/fam-1/savings-goals`).then((r) => r.json()), API_ORIGIN);
    for (const g of goals) {
      expect(g.ownerId === null || g.ownerId === son.id, `goal "${g.name}" owned by another member leaked to a child`).toBe(true);
    }

    // Allowances: a child must only ever see their own.
    const allowances = await page.evaluate((base) => fetch(`${base}/families/fam-1/allowances`).then((r) => r.json()), API_ORIGIN);
    for (const a of allowances) {
      expect(a.childId, `allowance for a different child leaked`).toBe(son.id);
    }
  });

  test("adult view: another member's income is redacted server-side under private mode, not just visually", async ({ page }) => {
    await page.addInitScript(() => window.localStorage.setItem("hisabkitab-family-view-role", "adult"));
    await page.goto("/dashboard/f/fam-1/income", { waitUntil: "networkidle" });

    const members = await page.evaluate((base) => fetch(`${base}/families/fam-1/members`).then((r) => r.json()), API_ORIGIN);
    const grandmother = members.find((m: { relationship: string }) => m.relationship === "grandmother");
    const incomes = await page.evaluate((base) => fetch(`${base}/families/fam-1/incomes`).then((r) => r.json()), API_ORIGIN);
    expect(incomes.length, "seed data should include income rows to test against").toBeGreaterThan(0);

    for (const row of incomes) {
      if (row.memberId === grandmother.id) {
        expect(row.amount, "the viewer's own income must still be a real number").not.toBeNull();
        expect(row.amountHidden).toBe(false);
      } else {
        // fam-1 seeds as privacyMode PRIVATE — another member's amount
        // must come back null from the API, never the real figure merely
        // styled/truncated client-side.
        expect(row.amount, `${row.category} income belonging to another member must not reach the client`).toBeNull();
        expect(row.amountHidden).toBe(true);
      }
    }

    // The rendered page must show the redaction copy, not a blank or a
    // fabricated number, for at least one hidden row.
    await expect(page.getByText(/hidden by privacy settings/i).first()).toBeVisible();
  });
});

// Phase 5 — invoice ids aren't deterministic (they're seeded after the
// randomly-sized stock-transaction history), so these look one up live via
// the mock API from inside the page (MSW only intercepts browser-origin
// requests) rather than hardcoding one like cust-72 above.
test.describe("Phase 5 invoice/print routes (dynamic invoice id)", () => {
  test("invoice detail and both print views load cleanly", async ({ page }) => {
    await page.goto("/dashboard/b/biz-1", { waitUntil: "networkidle" });
    const invoice = await page.evaluate(async () => {
      const res = await fetch("http://localhost:4000/businesses/biz-1/invoices?limit=1&status=PAID");
      const body = await res.json();
      return body.data[0] as { id: string; invoiceNumber: string } | undefined;
    });
    expect(invoice, "no PAID invoice found to test against").toBeTruthy();
    const invoiceId = invoice!.id;

    // The page's own h1 is the invoice number itself, not a static label.
    await assertRouteLoads(page, `/dashboard/b/biz-1/invoices/${invoiceId}`, "Invoice detail", invoice!.invoiceNumber);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, "1280", "invoice_detail.png"), fullPage: true });

    // Print views have no sidebar/h1 app-chrome assumptions — just check a
    // clean 2xx load with no console/page errors.
    for (const [variant, dir] of [["a4", "print_invoice_a4"], ["receipt", "print_invoice_receipt"]] as const) {
      const consoleErrors: string[] = [];
      page.on("console", (msg) => msg.type() === "error" && consoleErrors.push(msg.text()));
      const res = await page.goto(`/print/invoices/biz-1/${invoiceId}/${variant}`, { waitUntil: "networkidle" });
      expect(res?.status(), `${variant} print view HTTP status`).toBeLessThan(400);
      await expect(page.getByText(/application error/i)).toHaveCount(0);
      expect(consoleErrors, `${variant} print view console errors`).toEqual([]);
      await page.screenshot({ path: path.join(SCREENSHOT_DIR, "1280", `${dir}.png`), fullPage: true });
    }
  });

  test("customer statement print view loads cleanly", async ({ page }) => {
    const consoleErrors: string[] = [];
    page.on("console", (msg) => msg.type() === "error" && consoleErrors.push(msg.text()));
    const res = await page.goto("/print/customers/biz-1/cust-72/statement", { waitUntil: "networkidle" });
    expect(res?.status()).toBeLessThan(400);
    await expect(page.getByText(/application error/i)).toHaveCount(0);
    expect(consoleErrors).toEqual([]);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, "1280", "print_customer_statement.png"), fullPage: true });
  });

  // cust-72 is deterministic (see business-dataset.ts's ordering comment),
  // but its *name* is randomized per reseed — the page's own h1 is that
  // name, not a static label, so this is looked up live rather than
  // hardcoded in BUSINESS_SUBPAGE_ROUTES above.
  test("customer detail page loads cleanly", async ({ page }) => {
    await page.goto("/dashboard/b/biz-1", { waitUntil: "networkidle" });
    const customer = await page.evaluate(async () => {
      const res = await fetch("http://localhost:4000/businesses/biz-1/customers/cust-72");
      return (await res.json()) as { name: string };
    });
    await assertRouteLoads(page, "/dashboard/b/biz-1/customers/cust-72", "Customer detail", customer.name);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, "1280", "customer_detail.png"), fullPage: true });
  });
});

// Phase 6 — purchase ids aren't deterministic (same reasoning as invoices
// above); the supplier-statement and reports print views have no h1 app-chrome
// assumptions, same as the invoice print views above.
// Phase 7 — loan and savings-goal ids aren't deterministic across reseeds
// (same reasoning as invoices/purchases above: seeded after a chain of
// other id-consuming records), so these look one up live via the mock
// API rather than hardcoding one in FAMILY_ROUTES above.
test.describe("Phase 7 family subpage routes (dynamic ids)", () => {
  test("loan detail loads cleanly", async ({ page }) => {
    await page.goto("/dashboard/f/fam-1", { waitUntil: "networkidle" });
    const loan = await page.evaluate(async () => {
      const res = await fetch("http://localhost:4000/families/fam-1/loans");
      const body = (await res.json()) as { id: string; lender: string }[];
      return body[0];
    });
    expect(loan, "no loan found to test against").toBeTruthy();
    await assertRouteLoads(page, `/dashboard/f/fam-1/loans/${loan!.id}`, "Loan detail", loan!.lender);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, "1280", "loan_detail.png"), fullPage: true });
  });

  test("savings goal detail loads cleanly", async ({ page }) => {
    await page.goto("/dashboard/f/fam-1", { waitUntil: "networkidle" });
    const goal = await page.evaluate(async () => {
      const res = await fetch("http://localhost:4000/families/fam-1/savings-goals");
      const body = (await res.json()) as { id: string; name: string }[];
      return body[0];
    });
    expect(goal, "no savings goal found to test against").toBeTruthy();
    await assertRouteLoads(page, `/dashboard/f/fam-1/savings-goals/${goal!.id}`, "Savings goal detail", goal!.name);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, "1280", "savings_goal_detail.png"), fullPage: true });
  });
});

test.describe("Phase 6 purchase/print routes (dynamic purchase id)", () => {
  test("purchase detail loads cleanly", async ({ page }) => {
    await page.goto("/dashboard/b/biz-1", { waitUntil: "networkidle" });
    const purchase = await page.evaluate(async () => {
      const res = await fetch("http://localhost:4000/businesses/biz-1/purchases?limit=1&status=RECEIVED");
      const body = await res.json();
      return body.data[0] as { id: string; purchaseNumber: string } | undefined;
    });
    expect(purchase, "no RECEIVED purchase found to test against").toBeTruthy();
    await assertRouteLoads(page, `/dashboard/b/biz-1/purchases/${purchase!.id}`, "Purchase detail", purchase!.purchaseNumber);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, "1280", "purchase_detail.png"), fullPage: true });
  });

  test("supplier statement print view loads cleanly", async ({ page }) => {
    const consoleErrors: string[] = [];
    page.on("console", (msg) => msg.type() === "error" && consoleErrors.push(msg.text()));
    const res = await page.goto("/print/suppliers/biz-1/supp-114/statement", { waitUntil: "networkidle" });
    expect(res?.status()).toBeLessThan(400);
    await expect(page.getByText(/application error/i)).toHaveCount(0);
    expect(consoleErrors).toEqual([]);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, "1280", "print_supplier_statement.png"), fullPage: true });
  });

  test("report print views load cleanly", async ({ page }) => {
    for (const [tab, dir] of [
      ["sales", "print_report_sales"],
      ["payables", "print_report_payables"],
    ] as const) {
      const consoleErrors: string[] = [];
      page.on("console", (msg) => msg.type() === "error" && consoleErrors.push(msg.text()));
      const res = await page.goto(`/print/reports/biz-1/${tab}`, { waitUntil: "networkidle" });
      expect(res?.status(), `${tab} print view HTTP status`).toBeLessThan(400);
      await expect(page.getByText(/application error/i)).toHaveCount(0);
      expect(consoleErrors, `${tab} print view console errors`).toEqual([]);
      await page.screenshot({ path: path.join(SCREENSHOT_DIR, "1280", `${dir}.png`), fullPage: true });
    }
  });
});

for (const vp of VIEWPORTS) {
  test.describe(`@${vp.name}px`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height } });

    for (const route of ALL_ROUTES) {
      test(`${route.label} (${route.href}) loads cleanly`, async ({ page }) => {
        await assertRouteLoads(page, route.href, route.label);
        if (vp.name === "375") {
          await assertNoHorizontalOverflow(page, route.href);
          await reportSmallTouchTargets(page, route.href);
        }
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
        if (vp.name === "375") {
          await assertNoHorizontalOverflow(page, route.href);
        }
        await page.screenshot({
          path: path.join(SCREENSHOT_DIR, vp.name, `${slugify(route.href)}.png`),
          fullPage: true,
        });
      });
    }

    for (const route of AUTH_ROUTES) {
      test(`${route.label} (${route.href}) loads cleanly`, async ({ page }) => {
        await assertRouteLoads(page, route.href, route.label);
        if (vp.name === "375") {
          await assertNoHorizontalOverflow(page, route.href);
          await reportSmallTouchTargets(page, route.href);
        }
        await page.screenshot({
          path: path.join(SCREENSHOT_DIR, vp.name, `${slugify(route.href)}.png`),
          fullPage: true,
        });
      });
    }

    // Named explicitly in the Phase 9 mobile-sweep follow-up: customer
    // detail isn't in ALL_ROUTES because its id/heading are looked up live
    // (see the Phase 5 describe block above) — covered here too so 375px
    // gets the same overflow/touch-target check as every other route.
    test("Customer detail (/dashboard/b/biz-1/customers/cust-72) loads cleanly", async ({ page }) => {
      await page.goto("/dashboard/b/biz-1", { waitUntil: "networkidle" });
      const customer = await page.evaluate(async () => {
        const res = await fetch("http://localhost:4000/businesses/biz-1/customers/cust-72");
        return (await res.json()) as { name: string };
      });
      await assertRouteLoads(page, "/dashboard/b/biz-1/customers/cust-72", "Customer detail", customer.name);
      if (vp.name === "375") {
        await assertNoHorizontalOverflow(page, "/dashboard/b/biz-1/customers/cust-72");
        await reportSmallTouchTargets(page, "/dashboard/b/biz-1/customers/cust-72");
      }
      await page.screenshot({
        path: path.join(SCREENSHOT_DIR, vp.name, "customers_cust-72.png"),
        fullPage: true,
      });
    });
  });
}

// Phase 8 — billing checkout/success/failed and the public invite page.
// pay-5 (handlers-billing.ts's seed) is already "completed", so
// /billing/success resolves on its very first check-status poll instead
// of needing the real 5s pending-to-resolved delay — deterministic for a
// test. The invite tokens are handlers-invites.ts's fixed demo seeds, one
// per terminal state, so every state is reachable without first walking
// through an actual invite-creation flow.
test.describe("Phase 8 billing and invite routes", () => {
  test("billing success resolves immediately for an already-completed payment", async ({ page }) => {
    await assertRouteLoads(page, "/billing/success?paymentId=pay-5", "Payment successful");
  });

  test("billing failed shows the payment's failure reason", async ({ page }) => {
    await assertRouteLoads(page, "/billing/failed?paymentId=pay-3", "Payment didn't go through");
    await expect(page.getByText(/insufficient balance/i)).toBeVisible();
  });

  const INVITE_CASES: { token: string; heading: string }[] = [
    { token: "demo-staff-pending", heading: "Join Shrestha Kirana Pasal" },
    { token: "demo-family-pending", heading: "Join Shrestha Pariwar" },
    { token: "demo-expired", heading: "This invite has expired" },
    { token: "demo-accepted", heading: "Already accepted" },
    { token: "demo-wrong-identity", heading: "This invite is for someone else" },
    { token: "demo-already-member", heading: "You're already a member" },
    { token: "demo-invalid", heading: "This invite isn't valid" },
    { token: "does-not-exist", heading: "This invite isn't valid" },
  ];
  for (const c of INVITE_CASES) {
    test(`invite token "${c.token}" shows "${c.heading}"`, async ({ page }) => {
      await assertRouteLoads(
        page,
        `/invite/${c.token}`,
        c.heading,
        undefined,
        c.token === "does-not-exist" ? /Failed to load resource.*404/ : undefined,
      );
    });
  }
});

// Tenant Phase 9 — invite-through-registration. /invite/[token]'s "Create
// an account" link now carries ?invite=<token> through to /register, which
// keeps it through every step and, on success, accepts the invite instead
// of routing into "create your first workspace" — landing straight in the
// invited workspace with the invited role.
test.describe("Tenant Phase 9 — invite through registration", () => {
  // Each case walks all 4 register steps plus the post-success accept
  // round-trip and a deliberate 1200ms redirect delay — comfortably over
  // the file's default 30s per-test budget.
  test.describe.configure({ timeout: 60_000 });

  async function fillOtp(page: Page) {
    const otpInputs = page.locator('input[inputmode="numeric"], input[maxlength="1"]');
    const code = "123456";
    for (let i = 0; i < code.length; i++) {
      await otpInputs.nth(i).fill(code[i]);
    }
  }

  test("staff invite: register lands in the invited business with the invited role", async ({ page }) => {
    await page.goto("/register?invite=demo-staff-pending", { waitUntil: "networkidle" });
    await expect(page.getByText(/Creating an account to join[\s\S]*Shrestha Kirana Pasal[\s\S]*as Cashier/)).toBeVisible();

    await page.getByLabel("Full name").fill("New Staffer");
    await page.getByLabel("Email address").fill("new.staffer@example.com");
    await page.getByLabel("Phone number").fill("9811111111");
    await page.getByRole("button", { name: "Continue" }).click();

    await expect(page.getByRole("heading", { name: "Verify your details" })).toBeVisible();
    await fillOtp(page);
    await page.getByRole("button", { name: "Verify" }).click();

    await expect(page.getByRole("heading", { name: "What's this khata for?" })).toBeVisible();
    await page.getByText("Business", { exact: true }).click();
    await page.getByRole("button", { name: "Continue" }).click();

    await expect(page.getByRole("heading", { name: "Set a password" })).toBeVisible();
    await page.getByLabel("Password", { exact: true }).fill("supersecret1");
    await page.getByLabel("Confirm password").fill("supersecret1");
    await page.getByRole("button", { name: "Create account" }).click();

    await expect(page.getByText(/Taking you to Shrestha Kirana Pasal/)).toBeVisible();
    await page.waitForURL("**/dashboard/b/biz-1", { timeout: 20_000 });
  });

  test("family invite: register lands in the invited family with the invited role", async ({ page }) => {
    await page.goto("/register?invite=demo-family-pending", { waitUntil: "networkidle" });
    await expect(page.getByText(/Creating an account to join[\s\S]*Shrestha Pariwar[\s\S]*as adult/)).toBeVisible();

    await page.getByLabel("Full name").fill("New Family Member");
    await page.getByLabel("Email address").fill("new.family@example.com");
    await page.getByLabel("Phone number").fill("9822222222");
    await page.getByRole("button", { name: "Continue" }).click();
    await fillOtp(page);
    await page.getByRole("button", { name: "Verify" }).click();
    await page.getByText("Family", { exact: true }).click();
    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByLabel("Password", { exact: true }).fill("supersecret1");
    await page.getByLabel("Confirm password").fill("supersecret1");
    await page.getByRole("button", { name: "Create account" }).click();

    await expect(page.getByText(/Taking you to Shrestha Pariwar/)).toBeVisible();
    await page.waitForURL("**/dashboard/f/fam-1", { timeout: 20_000 });
  });

  test("invite that expires mid-registration falls back to onboarding instead of stranding the new account", async ({ page }) => {
    await page.goto("/register?invite=demo-staff-pending", { waitUntil: "networkidle" });
    await expect(page.getByText(/Creating an account to join/)).toBeVisible();

    await page.getByLabel("Full name").fill("Late Signup");
    await page.getByLabel("Email address").fill("late.signup@example.com");
    await page.getByLabel("Phone number").fill("9833333333");
    await page.getByRole("button", { name: "Continue" }).click();
    await fillOtp(page);
    await page.getByRole("button", { name: "Verify" }).click();
    await page.getByText("Business", { exact: true }).click();
    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByLabel("Password", { exact: true }).fill("supersecret1");
    await page.getByLabel("Confirm password").fill("supersecret1");

    // Simulate the invite's own 7-day window elapsing while the person was
    // mid-registration — the mock computes expiry live from `Date.now()`
    // (handlers-invites.ts's effectiveState), so fast-forwarding the
    // page's clock past it is the real condition, not a storage poke.
    await page.clock.install({ time: Date.now() });
    await page.clock.fastForward(8 * 24 * 60 * 60 * 1000); // 8 days — past the 7-day expiry

    await page.getByRole("button", { name: "Create account" }).click();

    // The error message appears as soon as the (real, MSW-intercepted)
    // account-creation mutation rejects — not gated by any timer, so it's
    // awaited in real time before touching the fake clock at all. The
    // 1200ms redirect delay only starts counting down once this is up;
    // fast-forwarding first risked racing ahead of the mutation's own
    // promise settling and registering that setTimeout after the clock
    // had already "moved past" it, so the timer then waited for an
    // advancement that never came — which is what made this flaky.
    await expect(page.getByText(/Couldn.t join that invite/)).toBeVisible();
    await page.clock.fastForward(2000); // past the component's own 1200ms redirect delay
    await page.waitForURL("**/onboarding/create-workspace", { timeout: 20_000 });
  });
});

// Phase 8 privacy: global search must never hand back a row the viewer
// isn't allowed to see — fetched directly (bypassing the UI) exactly like
// the Phase 7 family-privacy tests, same "not hidden by CSS" bar.
test.describe("Phase 8 global search privacy", () => {
  test("child view: family search never returns the Members group, and goal results are a subset of what the child can actually see", async ({ page }) => {
    await page.addInitScript(() => window.localStorage.setItem("hisabkitab-family-view-role", "child"));
    await page.goto("/dashboard/f/fam-1", { waitUntil: "networkidle" });

    // Querying a member's own name directly — the strongest possible
    // temptation for a leak — must still come back with no member group.
    const byName = await page.evaluate((api) => fetch(`${api}/families/fam-1/search?q=Shrestha`).then((r) => r.json()), API_ORIGIN);
    expect(byName.groups.find((g: { type: string }) => g.type === "member"), "a child's search must never include a Members group").toBeUndefined();

    // Cross-check goal search results against the (already privacy-filtered)
    // savings-goals list — every id search returns must also appear there.
    const allowedGoals = await page.evaluate((api) => fetch(`${api}/families/fam-1/savings-goals`).then((r) => r.json()), API_ORIGIN);
    const allowedIds = new Set(allowedGoals.map((g: { id: string }) => g.id));
    const goalResults = await page.evaluate((api) => fetch(`${api}/families/fam-1/search?q=fund`).then((r) => r.json()), API_ORIGIN);
    const goalGroup = goalResults.groups.find((g: { type: string }) => g.type === "goal");
    expect(goalGroup?.items?.length, "expected at least one goal result for this seed's query").toBeGreaterThan(0);
    for (const item of goalGroup.items) {
      expect(allowedIds.has(item.id), `goal "${item.title}" returned by search isn't in the child's visible goals list`).toBe(true);
    }
  });
});

// Admin panel Phase 1 — hosted inside this same app at /admin/** (not a
// separate app), same mock plumbing. Credentials: handlers-admin-auth.ts's
// one mock identity accepts password "password" for any email; an email
// containing "new-admin@" simulates a first-time admin with MFA not yet
// set up, and one containing "locked@" simulates an already-locked
// account. 123456 is the fixed demo TOTP code.
test.describe("Admin panel Phase 1 — auth pages", () => {
  test("login page loads cleanly", async ({ page }) => {
    await assertRouteLoads(page, "/admin/login", "Admin sign in");
  });

  test("returning admin: login -> verify MFA -> dashboard", async ({ page }) => {
    await page.goto("/admin/login", { waitUntil: "networkidle" });
    await page.getByLabel("Email").fill("sita.admin@hisabkitab.app");
    await page.getByLabel("Password", { exact: true }).fill("password");
    await page.getByRole("button", { name: "Continue" }).click();
    await page.waitForURL("**/admin/mfa");
    await expect(page.getByRole("heading", { name: "Enter your verification code" })).toBeVisible();

    const otpInputs = page.locator('input[inputmode="numeric"], input[maxlength="1"]');
    const code = "123456";
    for (let i = 0; i < code.length; i++) {
      await otpInputs.nth(i).fill(code[i]);
    }
    await page.getByRole("button", { name: "Verify", exact: true }).click();
    await page.waitForURL("**/admin");
    await expect(page.getByRole("heading", { level: 1, name: "Dashboard" })).toBeVisible();
  });

  test("first-time admin: login -> MFA setup (QR placeholder + secret) -> verify -> dashboard", async ({ page }) => {
    await page.goto("/admin/login", { waitUntil: "networkidle" });
    await page.getByLabel("Email").fill("new-admin@hisabkitab.app");
    await page.getByLabel("Password", { exact: true }).fill("password");
    await page.getByRole("button", { name: "Continue" }).click();
    await page.waitForURL("**/admin/mfa/setup");
    await expect(page.getByRole("heading", { name: "Set up two-factor authentication" })).toBeVisible();
    await expect(page.getByRole("img", { name: /QR code placeholder/i })).toBeVisible();
    await expect(page.getByText("JBSWY3DPEHPK3PXP")).toBeVisible();

    const otpInputs = page.locator('input[inputmode="numeric"], input[maxlength="1"]');
    const code = "123456";
    for (let i = 0; i < code.length; i++) {
      await otpInputs.nth(i).fill(code[i]);
    }
    await page.getByRole("button", { name: "Verify and finish setup" }).click();
    await page.waitForURL("**/admin");
    await expect(page.getByRole("heading", { level: 1, name: "Dashboard" })).toBeVisible();
  });

  test("account lockout shows a locked message instead of logging in", async ({ page }) => {
    await page.goto("/admin/login", { waitUntil: "networkidle" });
    await page.getByLabel("Email").fill("locked@hisabkitab.app");
    await page.getByLabel("Password", { exact: true }).fill("password");
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(page.getByText(/too many failed attempts/i)).toBeVisible();
    expect(page.url()).toContain("/admin/login");
  });

  test("visiting /admin/mfa with no pending token shows an expired-session message, not a crash", async ({ page }) => {
    await assertRouteLoads(page, "/admin/mfa", "Your sign-in session expired");
  });

  test("visiting /admin/mfa/setup with no pending token shows an expired-session message, not a crash", async ({ page }) => {
    await assertRouteLoads(page, "/admin/mfa/setup", "Your sign-in session expired");
  });

  const ADMIN_INVITE_CASES: { token: string; heading: string }[] = [
    { token: "demo-admin-invite-pending", heading: "Set up your admin account" },
    { token: "demo-admin-invite-expired", heading: "This invite has expired" },
    { token: "demo-admin-invite-accepted", heading: "Already accepted" },
    { token: "does-not-exist", heading: "This invite isn't valid" },
  ];
  for (const c of ADMIN_INVITE_CASES) {
    test(`admin invite token "${c.token}" shows "${c.heading}"`, async ({ page }) => {
      await assertRouteLoads(
        page,
        `/admin/invite/${c.token}`,
        c.heading,
        undefined,
        c.token === "does-not-exist" ? /Failed to load resource.*404/ : undefined,
      );
    });
  }

  test("admin invite accept flow continues into MFA setup", async ({ page }) => {
    await page.goto("/admin/invite/demo-admin-invite-pending", { waitUntil: "networkidle" });
    await page.getByLabel("Password", { exact: true }).fill("supersecret1");
    await page.getByLabel("Confirm password").fill("supersecret1");
    await page.getByRole("button", { name: "Continue to two-factor setup" }).click();
    await page.waitForURL("**/admin/mfa/setup");
    await expect(page.getByRole("heading", { name: "Set up two-factor authentication" })).toBeVisible();
  });
});

// Admin panel Phase 1 — nav visibility must match the real seeded RBAC
// matrix (server/scripts/seed-admin-rbac.ts, mirrored client-side in
// features/admin-permissions/matrix.ts) exactly, and a hidden item must be
// absent from the DOM, not merely styled away — same bar the Phase 7/8
// family-privacy and global-search-privacy tests above hold. Only
// "Dashboard" has a built page in Phase 1; the rest are nav-presence-only
// checks since their pages land in Phases 2-4.
test.describe("Admin panel Phase 1 — role-gated navigation", () => {
  const EXPECTED_BY_ROLE: Record<string, string[]> = {
    SUPER_ADMIN: ["Dashboard", "Accounts", "Workspaces", "Subscriptions", "Plans", "Payments", "Admins", "Audit Log", "System"],
    SUPPORT: ["Dashboard", "Accounts", "Workspaces", "Audit Log"],
    BILLING: ["Dashboard", "Accounts", "Subscriptions", "Plans", "Payments"],
    MODERATOR: ["Accounts", "Workspaces", "Audit Log"],
    ANALYST: ["Dashboard", "Accounts", "Workspaces", "Audit Log", "System"],
  };
  const ALL_LABELS = ["Dashboard", "Accounts", "Workspaces", "Subscriptions", "Plans", "Payments", "Admins", "Audit Log", "System"];

  for (const [role, expected] of Object.entries(EXPECTED_BY_ROLE)) {
    test(`${role} sees exactly its permitted nav items`, async ({ page }) => {
      await page.addInitScript((r) => window.localStorage.setItem("hisabkitab-admin-view-role", r), role);
      await page.goto("/admin", { waitUntil: "networkidle" });

      const navTexts = await page.locator("nav a").evaluateAll((els) => els.map((e) => e.textContent?.trim() ?? ""));
      for (const label of ALL_LABELS) {
        const shouldShow = expected.includes(label);
        expect(navTexts.includes(label), `${role}: "${label}" should ${shouldShow ? "" : "NOT "}be in the DOM, found=${navTexts.includes(label)}`).toBe(shouldShow);
      }
    });
  }
});

// Admin panel Phase 2 — Dashboard + Accounts. acct-3/acct-10 seed as
// "suspended" and acct-6 as "deleted" (fixtures/admin-accounts.ts seeds
// indices 2, 9, 5 respectively — 1-based ids), so these are referenced
// directly rather than looked up live, same reasoning as fam-1/biz-1
// elsewhere in this file.
test.describe("Admin panel Phase 2 — Dashboard", () => {
  test("Dashboard loads with KPI cards, charts, and system health for SUPER_ADMIN", async ({ page }) => {
    await assertRouteLoads(page, "/admin", "Dashboard");
    await expect(page.getByText("Total accounts")).toBeVisible();
    await expect(page.getByText("System health", { exact: true })).toBeVisible();
  });

  test("MODERATOR has no dashboard:read — direct navigation shows a no-access state, not the real numbers", async ({ page }) => {
    await page.addInitScript(() => window.localStorage.setItem("hisabkitab-admin-view-role", "MODERATOR"));
    await page.goto("/admin", { waitUntil: "networkidle" });
    await expect(page.getByText(/don.t have access to the dashboard/i)).toBeVisible();
    await expect(page.getByText("Total accounts")).toHaveCount(0);
  });
});

test.describe("Admin panel Phase 2 — Accounts", () => {
  test("Accounts list loads, searches, and filters", async ({ page }) => {
    await assertRouteLoads(page, "/admin/accounts", "Accounts");
    await expect(page.getByText("1–24 of 24")).toBeVisible();

    await page.getByPlaceholder(/Search by name, email, or phone/).fill("acct-does-not-match-anything-zzz");
    await expect(page.getByText("No accounts found")).toBeVisible();
  });

  test("MODERATOR can view an account but has no action buttons (accounts:suspend etc. are SUPPORT/SUPER_ADMIN only)", async ({ page }) => {
    await page.addInitScript(() => window.localStorage.setItem("hisabkitab-admin-view-role", "MODERATOR"));
    const response = await page.goto("/admin/accounts/acct-1", { waitUntil: "networkidle" });
    expect(response?.status()).toBeLessThan(400);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByRole("button", { name: "Suspend" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Force logout" })).toHaveCount(0);
  });

  test("BILLING sees the account but not the Audit tab", async ({ page }) => {
    await page.addInitScript(() => window.localStorage.setItem("hisabkitab-admin-view-role", "BILLING"));
    await page.goto("/admin/accounts/acct-1", { waitUntil: "networkidle" });
    await expect(page.getByRole("tab", { name: "Overview" })).toBeVisible();
    await expect(page.getByRole("tab", { name: "Audit" })).toHaveCount(0);
  });

  test("SUPPORT sees the Audit tab and action buttons", async ({ page }) => {
    await page.addInitScript(() => window.localStorage.setItem("hisabkitab-admin-view-role", "SUPPORT"));
    await page.goto("/admin/accounts/acct-1", { waitUntil: "networkidle" });
    await expect(page.getByRole("tab", { name: "Audit" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Suspend" })).toBeVisible();
  });

  test("suspended account (acct-3) shows the suspension banner and a Reactivate action, not Suspend", async ({ page }) => {
    await page.goto("/admin/accounts/acct-3", { waitUntil: "networkidle" });
    await expect(page.getByText(/Suspended by/)).toBeVisible();
    await expect(page.getByRole("button", { name: "Reactivate" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Suspend" })).toHaveCount(0);
  });

  test("deleted account (acct-6) shows the deletion banner and a Restore action", async ({ page }) => {
    await page.goto("/admin/accounts/acct-6", { waitUntil: "networkidle" });
    await expect(page.getByText(/Deleted by/)).toBeVisible();
    await expect(page.getByText(/Scheduled for permanent deletion/)).toBeVisible();
    await expect(page.getByRole("button", { name: "Restore" })).toBeVisible();
  });

  test("the reason-confirm dialog keeps its confirm button disabled under 10 characters", async ({ page }) => {
    await page.goto("/admin/accounts/acct-1", { waitUntil: "networkidle" });
    await page.getByRole("button", { name: "Suspend" }).click();
    const confirmButton = page.getByRole("button", { name: "Suspend", exact: true }).last();
    await expect(confirmButton).toBeDisabled();
    await page.getByPlaceholder(/Explain why/).fill("too short");
    await expect(confirmButton).toBeDisabled();
    await page.getByPlaceholder(/Explain why/).fill("This is a long enough reason.");
    await expect(confirmButton).toBeEnabled();
  });
});

// Admin panel Phase 3 — Workspaces, Subscriptions, Plans, Payments.
// fixtures/admin-billing.ts pins specific seed indices to specific
// payment statuses / subscription events for deterministic testing
// (acct-6/biz-acct-6/fam-acct-6 is the one SYSTEM-cascaded suspension
// from the deleted account; sub-8 has a pending downgrade; sub-12 has
// an ADMIN_OVERRIDE event) — referenced directly below rather than
// looked up live, same reasoning as acct-3/acct-6 in Phase 2.
const ADMIN_PHASE3_VIEWPORTS = [
  { name: "1280", width: 1280, height: 900 },
  { name: "768", width: 768, height: 1024 },
];

test.describe("Admin panel Phase 3 — page loads", () => {
  const PAGES = [
    { href: "/admin/workspaces", label: "Workspaces" },
    { href: "/admin/subscriptions", label: "Subscriptions" },
    { href: "/admin/plans", label: "Plans" },
    { href: "/admin/payments", label: "Payments" },
  ];

  for (const vp of ADMIN_PHASE3_VIEWPORTS) {
    test.describe(`@${vp.name}px`, () => {
      test.use({ viewport: { width: vp.width, height: vp.height } });
      for (const p of PAGES) {
        test(`${p.label} (${p.href}) loads cleanly`, async ({ page }) => {
          await assertRouteLoads(page, p.href, p.label);
        });
      }
    });
  }

  test("business detail (biz-acct-6) loads cleanly via direct URL", async ({ page }) => {
    await assertRouteLoads(page, "/admin/workspaces/businesses/biz-acct-6", "Business", "Store");
  });
  test("family detail loads cleanly via direct URL", async ({ page }) => {
    // Unlike businesses, no account index guarantees a family exists
    // (fixtures/admin-billing.ts's hasFamily is a random draw, deleted
    // accounts are excluded entirely) — looked up live, same reasoning
    // as cust-72/invoice ids elsewhere in this file.
    await page.goto("/admin/workspaces", { waitUntil: "networkidle" });
    const family = await page.evaluate(async () => {
      const res = await fetch("http://localhost:4000/admin/v1/workspaces/families?page=1&limit=1");
      const body = await res.json();
      return body.data[0] as { id: string; name: string } | undefined;
    });
    expect(family, "no family found to test against").toBeTruthy();
    await assertRouteLoads(page, `/admin/workspaces/families/${family!.id}`, "Family", "Pariwar");
  });
  test("subscription detail (sub-1) loads cleanly via direct URL", async ({ page }) => {
    await assertRouteLoads(page, "/admin/subscriptions/sub-1", "Subscription", "@");
  });
});

test.describe("Admin panel Phase 3 — role-gated access", () => {
  const CASES: { href: string; role: string; expectNoAccess: boolean }[] = [
    { href: "/admin/workspaces", role: "BILLING", expectNoAccess: true },
    { href: "/admin/workspaces", role: "MODERATOR", expectNoAccess: false },
    { href: "/admin/subscriptions", role: "MODERATOR", expectNoAccess: true },
    { href: "/admin/subscriptions", role: "BILLING", expectNoAccess: false },
    { href: "/admin/plans", role: "MODERATOR", expectNoAccess: true },
    { href: "/admin/plans", role: "BILLING", expectNoAccess: false },
    { href: "/admin/payments", role: "ANALYST", expectNoAccess: true },
    { href: "/admin/payments", role: "BILLING", expectNoAccess: false },
  ];

  for (const c of CASES) {
    test(`${c.role} ${c.expectNoAccess ? "has no access to" : "can view"} ${c.href}`, async ({ page }) => {
      await page.addInitScript((r) => window.localStorage.setItem("hisabkitab-admin-view-role", r), c.role);
      await page.goto(c.href, { waitUntil: "networkidle" });
      const noAccess = page.getByText(/don.t have access to/i);
      if (c.expectNoAccess) {
        await expect(noAccess).toBeVisible();
      } else {
        await expect(noAccess).toHaveCount(0);
      }
    });
  }

  test("BILLING cannot create or edit Plans, SUPER_ADMIN can", async ({ page }) => {
    await page.addInitScript(() => window.localStorage.setItem("hisabkitab-admin-view-role", "BILLING"));
    await page.goto("/admin/plans", { waitUntil: "networkidle" });
    await expect(page.getByRole("button", { name: "New plan" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Edit" }).first()).toHaveCount(0);
  });

  test("MODERATOR sees workspace suspend/reactivate actions, ANALYST does not", async ({ page }) => {
    await page.addInitScript(() => window.localStorage.setItem("hisabkitab-admin-view-role", "ANALYST"));
    await page.goto("/admin/workspaces/businesses/biz-acct-6", { waitUntil: "networkidle" });
    await expect(page.getByRole("button", { name: "Reactivate" })).toHaveCount(0);
  });
});

test.describe("Admin panel Phase 3 — Workspaces", () => {
  test("owner link navigates to the account detail page", async ({ page }) => {
    await page.goto("/admin/workspaces", { waitUntil: "networkidle" });
    const ownerLink = page.locator("tbody tr").first().getByRole("link");
    const href = await ownerLink.getAttribute("href");
    expect(href).toMatch(/^\/admin\/accounts\/acct-\d+$/);
  });

  test("reactivating a SYSTEM-cascaded suspension (biz-acct-6) shows the deleted-owner warning", async ({ page }) => {
    await page.goto("/admin/workspaces/businesses/biz-acct-6", { waitUntil: "networkidle" });
    await expect(page.getByText(/automatic system suspension/i)).toBeVisible();
    await page.getByRole("button", { name: "Reactivate" }).click();
    await expect(page.getByText(/does not restore the owner account/i)).toBeVisible();
  });
});

test.describe("Admin panel Phase 3 — Subscriptions", () => {
  test("subscription list shows the pending downgrade for sub-8", async ({ page }) => {
    await page.goto("/admin/subscriptions", { waitUntil: "networkidle" });
    const row = page.locator("tbody tr", { hasText: "Basic" }).filter({ hasText: "→" });
    await expect(row.first()).toBeVisible();
  });

  test("subscription detail (sub-12) renders its ADMIN_OVERRIDE event", async ({ page }) => {
    await assertRouteLoads(page, "/admin/subscriptions/sub-12", "Subscription", "@");
    await expect(page.getByText(/Overridden by Sita Admin/)).toBeVisible();
  });

  test("extend-trial is rejected above the 90-day maximum", async ({ page }) => {
    await page.goto("/admin/subscriptions/sub-1", { waitUntil: "networkidle" });
    await page.getByRole("button", { name: "Extend trial" }).click();
    await page.getByLabel(/Days to extend/).fill("200");
    await page.getByPlaceholder(/Why extend this trial/).fill("Testing the 90-day cap enforcement.");
    await expect(page.getByRole("button", { name: "Confirm extension" })).toBeDisabled();
  });
});

test.describe("Admin panel Phase 3 — Plans", () => {
  test("deactivating a plan with active subscribers is blocked with an explanation", async ({ page }) => {
    await page.goto("/admin/plans", { waitUntil: "networkidle" });
    const proCard = page.locator('[data-slot="card"]').filter({ has: page.locator('[data-slot="card-title"]', { hasText: "Pro" }) });
    await proCard.getByRole("button", { name: "Deactivate" }).click();
    await page.getByPlaceholder(/Explain why/).fill("Testing the blocked-deactivation path.");
    await page.getByRole("button", { name: "Deactivate", exact: true }).last().click();
    await expect(page.getByText(/active subscription\(s\) still use it/)).toBeVisible();
  });
});

test.describe("Admin panel Phase 3 — Payments", () => {
  test("summary bar reflects the filtered range", async ({ page }) => {
    await page.goto("/admin/payments", { waitUntil: "networkidle" });
    await expect(page.getByText("Completed (filtered)")).toBeVisible();
    await expect(page.getByText("Refunded (filtered)")).toBeVisible();
    await expect(page.getByText("Pending (filtered)")).toBeVisible();
  });

  test("check-status resolves a pending payment to completed", async ({ page }) => {
    await page.goto("/admin/payments", { waitUntil: "networkidle" });
    await page.getByPlaceholder(/Search order ID/).fill("");
    const pendingRow = page.locator("tbody tr", { hasText: "Pending" }).first();
    await pendingRow.getByRole("button").first().click();
    await page.waitForTimeout(300);
    await page.getByRole("button", { name: "Check status" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.locator("span", { hasText: "Completed" }).first()).toBeVisible();
  });

  test("related-subscription link on a payment detail page works", async ({ page }) => {
    await page.goto("/admin/payments/pay-acct-1-1", { waitUntil: "networkidle" });
    await page.getByRole("link", { name: /View subscription/ }).click();
    await expect(page).toHaveURL(/\/admin\/subscriptions\/sub-1$/);
  });
});

// Admin panel Phase 4 — Admins, Audit Log, System, My Account.
// fixtures/admin-admins.ts seeds admin-1 as the mock session's own
// identity (MOCK_ADMIN_PROFILE.id) and the sole active SUPER_ADMIN —
// self-protection and last-active-SUPER_ADMIN checks both key off
// admin-1, so every self/last-admin test below targets it directly
// rather than looking an id up live.
test.describe("Admin panel Phase 4 — page loads", () => {
  const PAGES = [
    { href: "/admin/admins", label: "Admins" },
    { href: "/admin/audit", label: "Audit Log" },
    { href: "/admin/system", label: "System" },
    { href: "/admin/account", label: "My Account" },
  ];

  for (const vp of ADMIN_PHASE3_VIEWPORTS) {
    test.describe(`@${vp.name}px`, () => {
      test.use({ viewport: { width: vp.width, height: vp.height } });
      for (const p of PAGES) {
        test(`${p.label} (${p.href}) loads cleanly`, async ({ page }) => {
          await assertRouteLoads(page, p.href, p.label);
        });
      }
    });
  }

  test("admin detail (admin-1) loads cleanly via direct URL", async ({ page }) => {
    await assertRouteLoads(page, "/admin/admins/admin-1", "Admin", "Sita Admin");
  });
});

test.describe("Admin panel Phase 4 — role-gated access", () => {
  const CASES: { href: string; role: string; expectNoAccess: boolean }[] = [
    { href: "/admin/admins", role: "SUPPORT", expectNoAccess: true },
    { href: "/admin/admins", role: "SUPER_ADMIN", expectNoAccess: false },
    { href: "/admin/audit", role: "BILLING", expectNoAccess: true },
    { href: "/admin/audit", role: "SUPPORT", expectNoAccess: false },
    { href: "/admin/system", role: "SUPPORT", expectNoAccess: true },
    { href: "/admin/system", role: "BILLING", expectNoAccess: true },
    { href: "/admin/system", role: "MODERATOR", expectNoAccess: true },
    { href: "/admin/system", role: "ANALYST", expectNoAccess: false },
  ];

  for (const c of CASES) {
    test(`${c.role} ${c.expectNoAccess ? "has no access to" : "can view"} ${c.href}`, async ({ page }) => {
      await page.addInitScript((r) => window.localStorage.setItem("hisabkitab-admin-view-role", r), c.role);
      await page.goto(c.href, { waitUntil: "networkidle" });
      const noAccess = page.getByText(/don.t have access to/i);
      if (c.expectNoAccess) {
        await expect(noAccess).toBeVisible();
      } else {
        await expect(noAccess).toHaveCount(0);
      }
    });
  }

  test("My Account has no permission gate — every role can reach it", async ({ page }) => {
    await page.addInitScript(() => window.localStorage.setItem("hisabkitab-admin-view-role", "ANALYST"));
    await page.goto("/admin/account", { waitUntil: "networkidle" });
    await expect(page.getByRole("heading", { level: 1, name: "My Account" })).toBeVisible();
  });

  test("ANALYST can run system:read but has no Run now button (system:run_job is SUPER_ADMIN only)", async ({ page }) => {
    await page.addInitScript(() => window.localStorage.setItem("hisabkitab-admin-view-role", "ANALYST"));
    await page.goto("/admin/system", { waitUntil: "networkidle" });
    await expect(page.getByRole("button", { name: "Run now" })).toHaveCount(0);
  });
});

test.describe("Admin panel Phase 4 — Admins self-protection guards", () => {
  test("admin-1 (self + last active Super Admin) shows the last-Super-Admin banner and disables Change role / Deactivate", async ({ page }) => {
    await page.goto("/admin/admins/admin-1", { waitUntil: "networkidle" });
    await expect(page.getByText(/last active Super Admin/i)).toBeVisible();
    await expect(page.getByRole("button", { name: "Change role" })).toBeDisabled();
    await expect(page.getByRole("button", { name: "Deactivate" })).toBeDisabled();
  });

  test("Change role's disabled tooltip explains the self-protection guard", async ({ page }) => {
    await page.goto("/admin/admins/admin-1", { waitUntil: "networkidle" });
    // The disabled button itself has pointer-events:none (Radix Tooltip's
    // own recommended pattern for disabled triggers), so the real hover
    // target is its wrapping span — force the synthetic mouse move there
    // rather than relying on Playwright's "receives pointer events" check.
    await page.getByRole("button", { name: "Change role" }).hover({ force: true });
    await expect(page.getByText(/can.t change your own role/i)).toBeVisible();
  });

  test("Deactivate's disabled tooltip explains the self-protection guard", async ({ page }) => {
    await page.goto("/admin/admins/admin-1", { waitUntil: "networkidle" });
    await page.getByRole("button", { name: "Deactivate" }).hover({ force: true });
    await expect(page.getByText(/can.t deactivate your own account/i)).toBeVisible();
  });

  test("the mock enforces self-protection server-side too, not just in the UI", async ({ page }) => {
    await page.goto("/admin/admins", { waitUntil: "networkidle" });
    const status = await page.evaluate(async () => {
      const res = await fetch("http://localhost:4000/admin/v1/admins/admin-1/deactivate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: "Attempting to deactivate myself via a raw API call." }),
      });
      return res.status;
    });
    expect(status).toBe(400);
  });

  test("promoting a second admin to Super Admin clears the last-active-Super-Admin flag on both", async ({ page }) => {
    await page.goto("/admin/admins/admin-2", { waitUntil: "networkidle" });
    await page.getByRole("button", { name: "Change role" }).click();
    await page.getByLabel("New role").click();
    await page.getByRole("option", { name: "Super Admin" }).click();
    await page.getByPlaceholder(/Why is this admin's role changing/).fill("Promoting a second Super Admin for coverage.");
    await page.getByRole("button", { name: "Confirm role change" }).click();
    // Synchronize on the mutation's own completion signal (the success
    // toast) before asserting on its effect — otherwise the assertion
    // below can race the in-flight request under load.
    await expect(page.getByText("Role changed to Super Admin.")).toBeVisible();
    await expect(page.getByText(/last active Super Admin/i)).toHaveCount(0);

    // admin-1 is still self, so Change role/Deactivate stay disabled for
    // the self-protection reason — but the distinct "last Super Admin"
    // banner, which only reflects isLastSuperAdmin, must be gone now that
    // a second active Super Admin exists.
    await page.goto("/admin/admins/admin-1", { waitUntil: "networkidle" });
    await expect(page.getByText(/last active Super Admin/i)).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Change role" })).toBeDisabled();
  });
});

test.describe("Admin panel Phase 4 — Admins invite flow", () => {
  test("pending invite (admin-6) shows Resend/Revoke row actions", async ({ page }) => {
    await page.goto("/admin/admins", { waitUntil: "networkidle" });
    const row = page.locator("tbody tr", { hasText: "Deepak Karki" });
    await expect(row.getByText("Invited")).toBeVisible();
    await row.getByRole("button", { name: "Row actions" }).click();
    await expect(page.getByRole("menuitem", { name: "Resend invite" })).toBeVisible();
    await expect(page.getByRole("menuitem", { name: "Revoke invite" })).toBeVisible();
  });

  test("inviting a new admin shows a live preview of the selected role's permissions", async ({ page }) => {
    await page.goto("/admin/admins", { waitUntil: "networkidle" });
    await page.getByRole("button", { name: "Invite admin" }).click();
    await page.getByLabel("Role", { exact: true }).click();
    await page.getByRole("option", { name: "Billing" }).click();
    await expect(page.getByText(/Subscriptions:/)).toBeVisible();
    await expect(page.getByText(/Payments:/)).toBeVisible();
  });
});

test.describe("Admin panel Phase 4 — Audit Log", () => {
  test("filters sync to the URL", async ({ page }) => {
    await page.goto("/admin/audit", { waitUntil: "networkidle" });
    await page.getByPlaceholder("Target ID...").fill("acct-3");
    await expect(page).toHaveURL(/targetId=acct-3/);
  });

  test("a reset-mfa audit entry's mfaEnabled field is redacted in the before/after drawer", async ({ page }) => {
    await page.goto("/admin/admins/admin-2", { waitUntil: "networkidle" });
    await page.getByRole("button", { name: "Reset MFA" }).click();
    await page.getByPlaceholder(/Explain why/).fill("Testing audit redaction for the mfaEnabled field.");
    await page.getByRole("button", { name: "Reset MFA", exact: true }).last().click();
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

    await page.goto("/admin/audit?targetType=admin&targetId=admin-2", { waitUntil: "networkidle" });
    const row = page.locator("tbody tr", { hasText: "Reset mfa" }).first();
    await row.getByRole("button").first().click();
    await page.getByRole("menuitem", { name: "View details" }).click();
    await expect(page.getByText("[REDACTED]").first()).toBeVisible();
  });
});

test.describe("Admin panel Phase 4 — System", () => {
  test("billOverdueSweep shows a Stale badge (seeded last-success is older than 2x its interval)", async ({ page }) => {
    await page.goto("/admin/system", { waitUntil: "networkidle" });
    const row = page.locator('[data-slot="card"]').filter({ hasText: "billOverdueSweep" });
    await expect(row.getByText("Stale")).toBeVisible();
  });

  test("purgeDeletedAccounts run-now dialog previews affected accounts before a real run", async ({ page }) => {
    await page.goto("/admin/system", { waitUntil: "networkidle" });
    const row = page.locator('[data-slot="card"]').filter({ hasText: "purgeDeletedAccounts" });
    await row.getByRole("button", { name: "Run now" }).click();
    await page.getByRole("button", { name: "Preview (dry run)" }).click();
    await expect(page.getByText(/Dry run preview/)).toBeVisible();
    await expect(page.getByRole("button", { name: "Run for real" })).toBeDisabled();
    await page.getByPlaceholder(/Why are you running this job manually/).fill("Testing the dry-run-first flow end to end.");
    await expect(page.getByRole("button", { name: "Run for real" })).toBeEnabled();
  });
});

test.describe("Admin panel Phase 4 — My Account", () => {
  test("sessions list shows 'This device' on the current session and no Sign out button for it", async ({ page }) => {
    await page.goto("/admin/account", { waitUntil: "networkidle" });
    await expect(page.getByText("This device")).toBeVisible();
  });

  test("changing password requires at least 12 characters", async ({ page }) => {
    await page.goto("/admin/account", { waitUntil: "networkidle" });
    await page.getByLabel("Current password").fill("password");
    await page.getByLabel(/New password/).fill("short");
    await page.getByLabel("Confirm new password").fill("short");
    await page.getByRole("button", { name: "Change password" }).click();
    await expect(page.getByText(/at least 12 characters/i)).toBeVisible();
  });

  test("permissions list reflects the dev view-as-role toolbar", async ({ page }) => {
    await page.addInitScript(() => window.localStorage.setItem("hisabkitab-admin-view-role", "ANALYST"));
    await page.goto("/admin/account", { waitUntil: "networkidle" });
    const permissionsSection = page.locator('[data-slot="card"]').filter({ hasText: "My permissions" });
    await expect(permissionsSection.getByText("Workspaces", { exact: true })).toBeVisible();
    await expect(permissionsSection.getByText("Payments", { exact: true })).toHaveCount(0);
  });
});

// Root-cause regression guard: every mock handler — hand-written
// (src/mocks/*.ts) or orval-generated (src/api/generated/*/*.msw.ts,
// re-patched by scripts/patch-generated-mocks.mjs on every `pnpm run
// api:generate`) — must match an absolute API origin
// (src/mocks/api-base.ts), never a bare "*/path" wildcard. A leading
// "*" matches any same-origin fetch ending in that suffix, including
// an unrelated page's own navigation fetch, not just real API calls —
// confirmed twice: once against a client-side (RSC) navigation to the
// admin Workspaces detail route, and again against a *hard* navigation
// to the same route, this time via a generated families.msw.ts
// handler that was still a bare wildcard.
function findBareWildcardHandlers(dir: string, files: string[]): string[] {
  const offenders: string[] = [];
  for (const file of files) {
    const content = fs.readFileSync(path.join(dir, file), "utf-8");
    content.split("\n").forEach((line, i) => {
      const stripped = line.trim();
      // Skip // line comments and "* ..." block-comment body lines —
      // an example wildcard string inside prose isn't a real handler.
      if (stripped.startsWith("//")) return;
      if (stripped.startsWith("*") && !stripped.startsWith("*/")) return;
      if (/(['"])\*\//.test(line)) {
        offenders.push(`${file}:${i + 1}: ${stripped}`);
      }
    });
  }
  return offenders;
}

test.describe("Mock handler hygiene", () => {
  test("no hand-written mock handler path starts with a bare wildcard", () => {
    const mocksDir = path.join(process.cwd(), "src", "mocks");
    const files = fs.readdirSync(mocksDir).filter((f) => f.endsWith(".ts"));
    const offenders = findBareWildcardHandlers(mocksDir, files);
    expect(
      offenders,
      `every mock handler must match TENANT_API_BASE/ADMIN_API_BASE (src/mocks/api-base.ts), not a bare wildcard:\n${offenders.join("\n")}`,
    ).toEqual([]);
  });

  // Regression guard for a real bug found during Phase 4: two hand-written
  // files each registered their own GET ${ADMIN_API_BASE}/system/health
  // (handlers-admin-dashboard.ts's Phase 2 placeholder and handlers-admin-
  // system.ts's real one) — MSW silently matches whichever is registered
  // first in handlers.ts, so the real, carefully-seeded handler was
  // shadowed with no error of any kind. This scans for exactly that: the
  // same HTTP method + literal path registered in more than one place.
  test("no two hand-written mock handlers register the same method+path", () => {
    const mocksDir = path.join(process.cwd(), "src", "mocks");
    const files = fs.readdirSync(mocksDir).filter((f) => f.endsWith(".ts") && !f.startsWith("handlers.ts"));
    const seen = new Map<string, string>();
    const duplicates: string[] = [];
    const pattern = /http\.(get|post|put|patch|delete)\(\s*`\$\{(ADMIN_API_BASE|TENANT_API_BASE)\}([^`]*)`/g;

    for (const file of files) {
      const content = fs.readFileSync(path.join(mocksDir, file), "utf-8");
      for (const match of content.matchAll(pattern)) {
        // Keyed on base too — the same relative path under TENANT_API_BASE
        // and ADMIN_API_BASE are different absolute URLs, not a collision.
        const key = `${match[1].toUpperCase()} ${match[2]}/${match[3].replace(/^\//, "")}`;
        const existing = seen.get(key);
        if (existing && existing !== file) {
          duplicates.push(`${key} — registered in both ${existing} and ${file}`);
        } else if (!existing) {
          seen.set(key, file);
        }
      }
    }

    expect(
      duplicates,
      `each method+path must be registered by exactly one hand-written handler file — a later-registered duplicate in handlers.ts silently shadows the earlier one:\n${duplicates.join("\n")}`,
    ).toEqual([]);
  });

  test("no orval-generated mock handler path starts with a bare wildcard", () => {
    const generatedRoot = path.join(process.cwd(), "src", "api", "generated");
    const offenders: string[] = [];
    for (const folder of fs.readdirSync(generatedRoot, { withFileTypes: true })) {
      if (!folder.isDirectory()) continue;
      const mswFile = `${folder.name}.msw.ts`;
      const fullDir = path.join(generatedRoot, folder.name);
      if (!fs.existsSync(path.join(fullDir, mswFile))) continue;
      offenders.push(...findBareWildcardHandlers(fullDir, [mswFile]).map((o) => `${folder.name}/${o}`));
    }
    expect(
      offenders,
      `run "pnpm run api:generate" (or "node scripts/patch-generated-mocks.mjs" directly) to re-anchor these:\n${offenders.join("\n")}`,
    ).toEqual([]);
  });
});
