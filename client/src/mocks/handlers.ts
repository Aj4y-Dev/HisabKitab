import { http, HttpResponse } from "msw";
import type { HttpResponseResolver, RequestHandler } from "msw";
import type { Business } from "@/api/generated/models/business";
import type { Family } from "@/api/generated/models/family";
import { getBusinessesMock } from "@/api/generated/businesses/businesses.msw";
import { getFamiliesMock } from "@/api/generated/families/families.msw";
import { getAuthMock } from "@/api/generated/auth/auth.msw";
import { getAllowancesMock } from "@/api/generated/allowances/allowances.msw";
import { getAuditLogsMock } from "@/api/generated/audit-logs/audit-logs.msw";
import { getBillsMock } from "@/api/generated/bills/bills.msw";
import { getBudgetsMock } from "@/api/generated/budgets/budgets.msw";
import { getCategoriesMock } from "@/api/generated/categories/categories.msw";
import { getCustomersMock } from "@/api/generated/customers/customers.msw";
import { getExpensesMock } from "@/api/generated/expenses/expenses.msw";
import { getFamilyExpensesMock } from "@/api/generated/family-expenses/family-expenses.msw";
import { getFamilyIncomeMock } from "@/api/generated/family-income/family-income.msw";
import { getFamilyMembersMock } from "@/api/generated/family-members/family-members.msw";
import { getGoalContributionsMock } from "@/api/generated/goal-contributions/goal-contributions.msw";
import { getHealthMock } from "@/api/generated/health/health.msw";
import { getInvoiceItemsMock } from "@/api/generated/invoice-items/invoice-items.msw";
import { getInvoicesMock } from "@/api/generated/invoices/invoices.msw";
import { getKhataEntriesMock } from "@/api/generated/khata-entries/khata-entries.msw";
import { getLoansMock } from "@/api/generated/loans/loans.msw";
import { getPermissionsMock } from "@/api/generated/permissions/permissions.msw";
import { getProductsMock } from "@/api/generated/products/products.msw";
import { getPurchaseItemsMock } from "@/api/generated/purchase-items/purchase-items.msw";
import { getPurchasesMock } from "@/api/generated/purchases/purchases.msw";
import { getSavingsGoalsMock } from "@/api/generated/savings-goals/savings-goals.msw";
import { getStaffMock } from "@/api/generated/staff/staff.msw";
import { getStockTransactionsMock } from "@/api/generated/stock-transactions/stock-transactions.msw";
import { getSubscriptionMock } from "@/api/generated/subscription/subscription.msw";
import { getSuppliersMock } from "@/api/generated/suppliers/suppliers.msw";
import {
  BUSINESS_TYPES,
  SHOP_NAMES,
  daysAgoIso,
  randomAddress,
  randomPan,
  randomPhone,
} from "./fixtures/nepali";
import { getScenario } from "./scenario";
import {
  accountDeletedError,
  accountSuspendedError,
  applySlowScenario,
  conflictError,
  rateLimitedError,
  rotatingError,
  validationError,
  workspaceSuspendedError,
} from "./scenario-responses";
import { MOCK_AUTH_USER } from "./mock-session";
import type { Plan } from "@/api/manual-types";

let seq = 1;
const nextId = (prefix: string) => `${prefix}-${seq++}`;

const MOCK_USER = MOCK_AUTH_USER;

/**
 * The backend's own /auth/* responses have no declared Swagger
 * response type (orval generates `void` for every one of them — see
 * client/docs/backend-gaps.md), so the default generated mocks return
 * an empty 200 body, which breaks every existing page's `res.json()`
 * call. These replace them with the real documented shapes
 * (server/docs/frontend-changes.md's Phase 1 entry) so the whole
 * register -> verify-otp -> choose-plan -> set-password -> login flow
 * is actually usable end to end against mocks, not just typed.
 */
function authHandlers(): RequestHandler[] {
  const registrationToken = "mock-registration-token";

  return [
    // Sentinel values for exercising register's 409 branches without the
    // global scenario toggle, since they need to trigger on what the user
    // actually typed: email/phone containing "taken@"/"9800000000" ->
    // already-registered conflict; "deleted@" -> ACCOUNT_DELETED_CONTACT_SUPPORT.
    http.post("*/auth/register", async ({ request }) => {
      await applySlowScenario();
      if (getScenario() === "errors") {
        return validationError({ email: "This email is already registered." });
      }

      const body = (await request.json().catch(() => ({}))) as {
        email?: string;
        phone?: string;
      };
      const email = body.email?.toLowerCase() ?? "";
      const phone = body.phone ?? "";

      if (email.includes("deleted@")) return accountDeletedError();

      const emailTaken = email.includes("taken@");
      const phoneTaken = phone.includes("9800000000");
      if (emailTaken || phoneTaken) {
        return conflictError(
          "An account with that email or phone number already exists.",
          {
            ...(emailTaken ? { email: "This email is already registered." } : {}),
            ...(phoneTaken ? { phone: "This phone number is already registered." } : {}),
          },
        );
      }

      return HttpResponse.json(
        { message: "Verification code sent.", registrationToken },
        { status: 201 },
      );
    }),
    http.post("*/auth/verify-otp", async () => {
      await applySlowScenario();
      if (getScenario() === "errors") {
        return validationError({ otp: "That code is incorrect or expired." });
      }
      return HttpResponse.json({
        message: "OTP verified.",
        registrationToken,
        nextStep: "choose-plan",
      });
    }),
    http.post("*/auth/resend-otp", async () => {
      await applySlowScenario();
      return HttpResponse.json({
        message: "A new code has been sent.",
        registrationToken,
        nextStep: "verify-otp",
      });
    }),
    http.post("*/auth/choose-plan", async () => {
      await applySlowScenario();
      return HttpResponse.json({
        message: "Plan selected.",
        registrationToken,
        nextStep: "set-password",
      });
    }),
    http.post("*/auth/set-password", async () => {
      await applySlowScenario();
      return HttpResponse.json({
        accessToken: "mock-access-token",
        user: MOCK_USER,
      });
    }),

    http.post("*/auth/login", async ({ request }) => {
      await applySlowScenario();
      const scenario = getScenario();
      if (scenario === "errors") {
        return HttpResponse.json(
          { statusCode: 401, message: "Invalid email or password" },
          { status: 401 },
        );
      }
      if (scenario === "suspended") return accountSuspendedError();

      const body = (await request.json().catch(() => ({}))) as {
        identifier?: string;
        password?: string;
      };
      if (!body.identifier || !body.password) {
        return validationError({ password: "Password is required." });
      }

      // Sentinel identifiers for exercising login's other error branches
      // without the global scenario toggle.
      const identifier = body.identifier.toLowerCase();
      if (identifier.includes("ratelimited@")) return rateLimitedError();
      if (identifier.includes("suspended@")) return accountSuspendedError();
      if (body.password === "wrongpassword") {
        return HttpResponse.json(
          { statusCode: 401, message: "Invalid email or password" },
          { status: 401 },
        );
      }

      return HttpResponse.json({
        accessToken: "mock-access-token",
        user: MOCK_USER,
      });
    }),
    http.post("*/auth/refresh", async () => {
      await applySlowScenario();
      return HttpResponse.json({ accessToken: "mock-access-token" });
    }),
    http.post("*/auth/forgot-password", async () => {
      await applySlowScenario();
      return HttpResponse.json({
        message:
          "If an account with that email or phone exists, a password reset link has been sent.",
      });
    }),
    // ?token=expired / ?token=invalid are sentinels for exercising the
    // invalid/expired states directly from the URL, without the global
    // scenario toggle.
    http.post("*/auth/reset-password", async ({ request }) => {
      await applySlowScenario();
      if (getScenario() === "errors") {
        return validationError({ token: "This reset link has expired." });
      }
      const body = (await request.json().catch(() => ({}))) as {
        token?: string;
      };
      if (body.token === "expired") {
        return validationError({ token: "This reset link has expired." });
      }
      if (body.token === "invalid") {
        return validationError({ token: "This reset link is invalid." });
      }
      return HttpResponse.json({ message: "Password reset successfully." });
    }),
    http.post("*/auth/change-password", async () => {
      await applySlowScenario();
      return HttpResponse.json({ message: "Password changed successfully." });
    }),
    http.post("*/auth/logout", async () => {
      await applySlowScenario();
      return HttpResponse.json({ message: "Logged out successfully." });
    }),
  ];
}

/**
 * GET /plans (public) — client/docs/backend-gaps.md gap #1, doesn't exist
 * on the tenant API yet. Shared by the Pricing page and register's plan
 * step. priceMonthly/priceYearly are -1 for Enterprise ("custom pricing"),
 * matching entitlements' existing "-1 = unlimited" convention.
 */
const PLANS: Plan[] = [
  {
    id: "plan-free",
    type: "free",
    name: "Free",
    slug: "free",
    priceMonthly: 0,
    priceYearly: 0,
    entitlements: {
      maxBusinesses: 1,
      maxStaffPerBusiness: 1,
      maxProductsPerBusiness: 30,
      maxInvoicesPerMonth: 20,
    },
    features: [
      "1 business, 1 user",
      "Up to 30 products",
      "20 invoices a month",
      "Basic khata (credit ledger)",
      "Basic inventory tracking",
      "Basic sales reports",
    ],
  },
  {
    id: "plan-basic",
    type: "basic",
    name: "Basic",
    slug: "basic",
    priceMonthly: 999,
    priceYearly: 799 * 12,
    entitlements: {
      maxBusinesses: 1,
      maxStaffPerBusiness: 3,
      maxProductsPerBusiness: 500,
      maxInvoicesPerMonth: 300,
    },
    features: [
      "Up to 500 products",
      "300 invoices a month",
      "Up to 3 staff users",
      "Full POS & billing",
      "Supplier management",
      "Expense tracking",
      "Standard reports",
    ],
  },
  {
    id: "plan-pro",
    type: "pro",
    name: "Pro",
    slug: "pro",
    priceMonthly: 2499,
    priceYearly: 1999 * 12,
    entitlements: {
      maxBusinesses: 1,
      maxStaffPerBusiness: 15,
      maxProductsPerBusiness: -1,
      maxInvoicesPerMonth: -1,
    },
    features: [
      "Unlimited products",
      "Unlimited invoices",
      "Up to 15 staff users",
      "Advanced inventory (stock alerts, batches)",
      "Advanced analytics & reports",
      "SMS & email reminders",
      "Priority support",
    ],
    isPopular: true,
  },
  {
    id: "plan-enterprise",
    type: "enterprise",
    name: "Enterprise",
    slug: "enterprise",
    priceMonthly: -1,
    priceYearly: -1,
    entitlements: {
      maxBusinesses: -1,
      maxStaffPerBusiness: -1,
      maxProductsPerBusiness: -1,
      maxInvoicesPerMonth: -1,
    },
    features: [
      "Multiple branches",
      "Custom user limits",
      "Advanced role management",
      "Custom integrations & API access",
      "Dedicated account manager",
      "SLA-backed support",
    ],
  },
];

function plansHandlers(): RequestHandler[] {
  return [
    http.get("*/plans", async () => {
      await applySlowScenario();
      if (getScenario() === "errors") return rotatingError("plans-list");
      return HttpResponse.json(PLANS);
    }),
  ];
}

function nepaliBusiness(overrides: Partial<Business> = {}): Business {
  return {
    id: nextId("biz"),
    accountId: "me",
    name: SHOP_NAMES[0],
    panNumber: randomPan(),
    vatNumber: randomPan(),
    // regNumber/logoUrl/fiscalYear/website are nullable on the real
    // entity but the generated type doesn't know that (the backend's
    // Swagger decorators are missing `nullable: true` here) — see
    // client/docs/backend-gaps.md. "" stands in for "not set".
    regNumber: "",
    logoUrl: "",
    businessType: BUSINESS_TYPES[0],
    industry: "Retail",
    currency: "NPR",
    timezone: "Asia/Kathmandu",
    language: "en",
    fiscalYear: "",
    address: randomAddress(),
    contactNumber: randomPhone(),
    email: "shop@example.com",
    website: "",
    status: "ACTIVE",
    suspendedAt: null,
    suspendedReason: null,
    suspendedBy: null,
    createdAt: daysAgoIso(120),
    ...overrides,
  };
}

function nepaliFamily(overrides: Partial<Family> = {}): Family {
  return {
    id: nextId("fam"),
    accountId: "me",
    name: "Shrestha Family",
    // photoUrl/description are nullable on the real entity — see the
    // same note on Business above.
    photoUrl: "",
    country: "Nepal",
    currency: "NPR",
    timezone: "Asia/Kathmandu",
    language: "en",
    address: randomAddress(),
    description: "",
    privacyMode: "PRIVATE",
    status: "ACTIVE",
    suspendedAt: null,
    suspendedReason: null,
    suspendedBy: null,
    createdAt: daysAgoIso(200),
    ...overrides,
  };
}

/**
 * The backend's own Swagger decorators don't declare a response type
 * for these three routes (no corresponding model exists under
 * ../api/generated/models) — see client/docs/backend-gaps.md. Shapes
 * below match the real backend exactly (confirmed against
 * server/docs/frontend-changes.md / backend-overview.md), just typed
 * by hand since orval had nothing to generate from.
 */
interface MockNotification {
  id: string;
  workspaceType: "BUSINESS" | "FAMILY" | null;
  workspaceId: string | null;
  eventType: string;
  title: string;
  body: string;
  channel: "IN_APP";
  readAt: string | null;
  createdAt: string;
}

interface MockSubscriptionMe {
  plan: { id: string; type: string; name: string };
  status: "active" | "trial" | "expired" | "cancelled";
  billingCycle: "monthly" | "yearly";
  startsAt: string;
  expiresAt: string;
  usage: Record<string, { used: number; limit: number | null }>;
}

// Workspaces created through the onboarding flow during this browser
// session — lets "create a workspace" -> "see it in the switcher" ->
// "open it" actually hang together, instead of each generated mock
// handler inventing unrelated fake data independently.
const createdBusinesses: Business[] = [];
const createdFamilies: Family[] = [];

function workspaceSwitcherHandlers(): RequestHandler[] {
  return [
    http.get("*/businesses", async () => {
      await applySlowScenario();
      const scenario = getScenario();
      if (scenario === "errors") return rotatingError("businesses-list");
      if (scenario === "empty") return HttpResponse.json([...createdBusinesses]);

      const suspended = scenario === "suspended";
      return HttpResponse.json([
        nepaliBusiness({
          id: "biz-1",
          name: SHOP_NAMES[0],
          status: suspended ? "SUSPENDED" : "ACTIVE",
          suspendedAt: suspended ? daysAgoIso(2) : null,
          suspendedReason: suspended ? "ACCOUNT_DELETED" : null,
        }),
        ...createdBusinesses,
      ]);
    }),
    http.post("*/businesses", async ({ request }) => {
      await applySlowScenario();
      if (getScenario() === "errors") {
        return validationError({ name: "A business with this name may already exist." });
      }
      const body = (await request.json()) as { name: string };
      const business = nepaliBusiness({ name: body.name });
      createdBusinesses.push(business);
      return HttpResponse.json(business, { status: 201 });
    }),
    http.get("*/businesses/:id", async ({ params }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return rotatingError("business-one");
      const id = String(params.id);
      const suspended = getScenario() === "suspended";
      if (id === "biz-1") {
        return HttpResponse.json(
          nepaliBusiness({
            id: "biz-1",
            name: SHOP_NAMES[0],
            status: suspended ? "SUSPENDED" : "ACTIVE",
            suspendedAt: suspended ? daysAgoIso(2) : null,
            suspendedReason: suspended ? "ACCOUNT_DELETED" : null,
          }),
        );
      }
      const existing = createdBusinesses.find((b) => b.id === id);
      if (existing) return HttpResponse.json(existing);
      return HttpResponse.json(
        { statusCode: 404, message: "Business not found" },
        { status: 404 },
      );
    }),

    http.get("*/families", async () => {
      await applySlowScenario();
      const scenario = getScenario();
      if (scenario === "errors") return rotatingError("families-list");
      if (scenario === "empty") return HttpResponse.json([...createdFamilies]);

      const suspended = scenario === "suspended";
      return HttpResponse.json([
        nepaliFamily({
          id: "fam-1",
          status: suspended ? "SUSPENDED" : "ACTIVE",
          suspendedAt: suspended ? daysAgoIso(2) : null,
          suspendedReason: suspended ? "ACCOUNT_DELETED" : null,
        }),
        ...createdFamilies,
      ]);
    }),
    http.post("*/families", async ({ request }) => {
      await applySlowScenario();
      if (getScenario() === "errors") {
        return validationError({ name: "A family with this name may already exist." });
      }
      const body = (await request.json()) as { name: string };
      const family = nepaliFamily({ name: body.name });
      createdFamilies.push(family);
      return HttpResponse.json(family, { status: 201 });
    }),
    http.get("*/families/:id", async ({ params }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return rotatingError("family-one");
      const id = String(params.id);
      const suspended = getScenario() === "suspended";
      if (id === "fam-1") {
        return HttpResponse.json(
          nepaliFamily({
            id: "fam-1",
            status: suspended ? "SUSPENDED" : "ACTIVE",
            suspendedAt: suspended ? daysAgoIso(2) : null,
            suspendedReason: suspended ? "ACCOUNT_DELETED" : null,
          }),
        );
      }
      const existingFamily = createdFamilies.find((f) => f.id === id);
      if (existingFamily) return HttpResponse.json(existingFamily);
      return HttpResponse.json(
        { statusCode: 404, message: "Family not found" },
        { status: 404 },
      );
    }),

    http.get("*/notifications/unread-count", async () => {
      await applySlowScenario();
      const scenario = getScenario();
      if (scenario === "errors") return rotatingError("unread-count");
      return HttpResponse.json({ count: scenario === "empty" ? 0 : 3 });
    }),
    http.get("*/notifications", async () => {
      await applySlowScenario();
      const scenario = getScenario();
      if (scenario === "errors") return rotatingError("notifications-list");

      const data: MockNotification[] =
        scenario === "empty"
          ? []
          : [
              {
                id: nextId("notif"),
                workspaceType: "BUSINESS",
                workspaceId: "biz-1",
                eventType: "LOW_STOCK",
                title: "Low stock alert",
                body: "Wai Wai Noodles is running low (8 left).",
                channel: "IN_APP",
                readAt: null,
                createdAt: daysAgoIso(0),
              },
              {
                id: nextId("notif"),
                workspaceType: "BUSINESS",
                workspaceId: "biz-1",
                eventType: "PAYMENT_RECEIVED",
                title: "Payment received",
                body: "Rs 2,499 received for invoice INV-0045.",
                channel: "IN_APP",
                readAt: null,
                createdAt: daysAgoIso(1),
              },
              {
                id: nextId("notif"),
                workspaceType: null,
                workspaceId: null,
                eventType: "TRIAL_ENDING_REMINDER",
                title: "Your trial is ending soon",
                body: "Your free trial ends in 3 days. Upgrade now to keep your current limits.",
                channel: "IN_APP",
                readAt: daysAgoIso(1),
                createdAt: daysAgoIso(2),
              },
            ];

      return HttpResponse.json({ data, meta: { page: 1, limit: 20, total: data.length } });
    }),
    http.patch("*/notifications/:id/read", async () => {
      await applySlowScenario();
      return HttpResponse.json({ message: "Marked as read." });
    }),
    http.post("*/notifications/read-all", async () => {
      await applySlowScenario();
      return HttpResponse.json({ message: "All notifications marked as read." });
    }),

    http.get("*/subscription/me", async () => {
      await applySlowScenario();
      const scenario = getScenario();
      if (scenario === "errors") return rotatingError("subscription-me");
      if (scenario === "suspended") return accountSuspendedError();

      const now = Date.now();
      const trialEnding = scenario === "trial-ending";
      const planLimit = scenario === "plan-limit";

      const body: MockSubscriptionMe = {
        plan: planLimit
          ? { id: "plan-free", type: "free", name: "Free" }
          : trialEnding
            ? { id: "plan-free", type: "free", name: "Free" }
            : { id: "plan-pro", type: "pro", name: "Pro" },
        status: trialEnding ? "trial" : "active",
        billingCycle: "monthly",
        startsAt: daysAgoIso(trialEnding ? 11 : 60),
        expiresAt: new Date(
          now + (trialEnding ? 3 : 300) * 24 * 60 * 60 * 1000,
        ).toISOString(),
        usage: planLimit
          ? {
              business: { used: 1, limit: 1 },
              product: { used: 20, limit: 20 },
              staff: { used: 1, limit: 1 },
            }
          : {
              business: { used: 1, limit: null },
              product: { used: 148, limit: null },
              staff: { used: 3, limit: null },
            },
      };
      return HttpResponse.json(body);
    }),
  ];
}

/**
 * Returns a workspace-suspended 403 for every tenant-scoped route
 * while the "suspended" scenario is active, except the switcher/
 * account-level routes above (which need to keep working so the
 * banner/account-suspended page itself can render). Returning
 * `undefined` otherwise is MSW's documented way to fall through to
 * the next matching handler, rather than a bug — the type below is
 * what http.all's resolver actually declares.
 */
function globalSuspensionGate(): RequestHandler[] {
  const maybeSuspend: HttpResponseResolver = () => {
    if (getScenario() === "suspended") return workspaceSuspendedError();
    return undefined;
  };
  return [
    http.all("*/businesses/:businessId/*", maybeSuspend),
    http.all("*/families/:familyId/*", maybeSuspend),
  ];
}

export const handlers: RequestHandler[] = [
  ...workspaceSwitcherHandlers(),
  ...globalSuspensionGate(),
  ...authHandlers(),
  ...plansHandlers(),
  ...getAuthMock(),
  ...getBusinessesMock(),
  ...getFamiliesMock(),
  ...getAllowancesMock(),
  ...getAuditLogsMock(),
  ...getBillsMock(),
  ...getBudgetsMock(),
  ...getCategoriesMock(),
  ...getCustomersMock(),
  ...getExpensesMock(),
  ...getFamilyExpensesMock(),
  ...getFamilyIncomeMock(),
  ...getFamilyMembersMock(),
  ...getGoalContributionsMock(),
  ...getHealthMock(),
  ...getInvoiceItemsMock(),
  ...getInvoicesMock(),
  ...getKhataEntriesMock(),
  ...getLoansMock(),
  ...getPermissionsMock(),
  ...getProductsMock(),
  ...getPurchaseItemsMock(),
  ...getPurchasesMock(),
  ...getSavingsGoalsMock(),
  ...getStaffMock(),
  ...getStockTransactionsMock(),
  ...getSubscriptionMock(),
  ...getSuppliersMock(),
];
