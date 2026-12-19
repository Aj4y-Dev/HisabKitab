import { http, HttpResponse } from "msw";
import type { HttpResponseResolver, RequestHandler } from "msw";
import { TENANT_API_BASE } from "./api-base";
import type { Business } from "@/api/generated/models/business";
import type { Family } from "@/api/generated/models/family";
import { getBusinessesMock } from "@/api/generated/businesses/businesses.msw";
import { getFamiliesMock } from "@/api/generated/families/families.msw";
import { getAuthMock } from "@/api/generated/auth/auth.msw";
import { getAllowancesMock } from "@/api/generated/allowances/allowances.msw";
import { getAuditLogsMock } from "@/api/generated/audit-logs/audit-logs.msw";
import { getBillsMock } from "@/api/generated/bills/bills.msw";
import { getBudgetsMock } from "@/api/generated/budgets/budgets.msw";
import { getExpensesMock } from "@/api/generated/expenses/expenses.msw";
import { getFamilyExpensesMock } from "@/api/generated/family-expenses/family-expenses.msw";
import { getFamilyIncomeMock } from "@/api/generated/family-income/family-income.msw";
import { getFamilyMembersMock } from "@/api/generated/family-members/family-members.msw";
import { getGoalContributionsMock } from "@/api/generated/goal-contributions/goal-contributions.msw";
import { getHealthMock } from "@/api/generated/health/health.msw";
import { getInvoiceItemsMock } from "@/api/generated/invoice-items/invoice-items.msw";
import { getLoansMock } from "@/api/generated/loans/loans.msw";
import { getPermissionsMock } from "@/api/generated/permissions/permissions.msw";
import { getPurchaseItemsMock } from "@/api/generated/purchase-items/purchase-items.msw";
import { getSavingsGoalsMock } from "@/api/generated/savings-goals/savings-goals.msw";
import { getStaffMock } from "@/api/generated/staff/staff.msw";
import { getSubscriptionMock } from "@/api/generated/subscription/subscription.msw";
import { businessHandlers } from "./handlers-business";
import { customersAndKhataHandlers } from "./handlers-customers";
import { invoicesAndItemsHandlers } from "./handlers-invoices";
import { suppliersHandlers } from "./handlers-suppliers";
import { purchasesHandlers } from "./handlers-purchases";
import { expensesHandlers } from "./handlers-expenses";
import { staffHandlers } from "./handlers-staff";
import { auditLogHandlers } from "./handlers-audit-log";
import { reportsHandlers } from "./handlers-reports";
import { familyMembersHandlers } from "./handlers-family-members";
import { familyIncomeHandlers } from "./handlers-family-income";
import { familyExpensesHandlers } from "./handlers-family-expenses";
import { budgetsHandlers } from "./handlers-budgets";
import { billsHandlers } from "./handlers-bills";
import { loansHandlers } from "./handlers-loans";
import { savingsGoalsHandlers } from "./handlers-savings-goals";
import { allowancesHandlers } from "./handlers-allowances";
import { familyDashboardHandlers } from "./handlers-family-dashboard";
import { familyReportsHandlers } from "./handlers-family-reports";
import { billingHandlers, getScheduledDowngrade } from "./handlers-billing";
import { invitesHandlers } from "./handlers-invites";
import { searchHandlers } from "./handlers-search";
import { securityHandlers, revokeOtherSessionsForPasswordChange } from "./handlers-security";
import { adminAuthHandlers } from "./handlers-admin-auth";
import { adminAccountsHandlers } from "./handlers-admin-accounts";
import { adminDashboardHandlers } from "./handlers-admin-dashboard";
import { adminAuditLogHandlers } from "./handlers-admin-audit";
import { adminWorkspacesHandlers } from "./handlers-admin-workspaces";
import { adminSubscriptionsHandlers } from "./handlers-admin-subscriptions";
import { adminPlansHandlers } from "./handlers-admin-plans";
import { adminPaymentsHandlers } from "./handlers-admin-payments";
import { adminAdminsHandlers } from "./handlers-admin-admins";
import { adminSystemHandlers } from "./handlers-admin-system";
import { WORKSPACES_KEY, NOTIFICATIONS_KEY, loadJSON, debouncedSave } from "./mock-db";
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
import { getFamilyViewRole } from "./family-role";
import type { Plan, PermissionCatalog, EffectivePermissions, FeatureKey, BusinessSettingsExtra, ScheduledDowngrade } from "@/api/manual-types";

let seq = 1;
const nextId = (prefix: string) => `${prefix}-${seq++}`;

const MOCK_USER = MOCK_AUTH_USER;

// Every handler below (and in every other handlers-*.ts file) matches
// against TENANT_API_BASE/ADMIN_API_BASE (src/mocks/api-base.ts) —
// never a bare "*/path" wildcard. See that file's header comment for
// why: a leading "*" matches any same-origin fetch ending in that
// suffix, including an unrelated page's own client-side navigation
// fetch, not just real API calls.
const tenantAuth = (path: string) => `${TENANT_API_BASE}/auth/${path}`;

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
    http.post(tenantAuth("register"), async ({ request }) => {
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
    http.post(tenantAuth("verify-otp"), async () => {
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
    http.post(tenantAuth("resend-otp"), async () => {
      await applySlowScenario();
      return HttpResponse.json({
        message: "A new code has been sent.",
        registrationToken,
        nextStep: "verify-otp",
      });
    }),
    http.post(tenantAuth("choose-plan"), async () => {
      await applySlowScenario();
      return HttpResponse.json({
        message: "Plan selected.",
        registrationToken,
        nextStep: "set-password",
      });
    }),
    http.post(tenantAuth("set-password"), async () => {
      await applySlowScenario();
      return HttpResponse.json({
        accessToken: "mock-access-token",
        user: MOCK_USER,
      });
    }),

    http.post(tenantAuth("login"), async ({ request }) => {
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
    http.post(tenantAuth("refresh"), async () => {
      await applySlowScenario();
      return HttpResponse.json({ accessToken: "mock-access-token" });
    }),
    http.post(tenantAuth("forgot-password"), async () => {
      await applySlowScenario();
      return HttpResponse.json({
        message:
          "If an account with that email or phone exists, a password reset link has been sent.",
      });
    }),
    // ?token=expired / ?token=invalid are sentinels for exercising the
    // invalid/expired states directly from the URL, without the global
    // scenario toggle.
    http.post(tenantAuth("reset-password"), async ({ request }) => {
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
    http.post(tenantAuth("change-password"), async ({ request }) => {
      await applySlowScenario();
      if (getScenario() === "errors") {
        return HttpResponse.json({ statusCode: 401, message: "Current password is incorrect." }, { status: 401 });
      }
      const body = (await request.json().catch(() => ({}))) as { currentPassword?: string; newPassword?: string };
      if (!body.currentPassword) {
        return HttpResponse.json({ statusCode: 401, message: "Current password is incorrect." }, { status: 401 });
      }
      if (!body.newPassword || body.newPassword.length < 8) {
        return validationError({ newPassword: "New password must be at least 8 characters." });
      }
      // Real AuthService.changePassword revokes every other session —
      // mirrored here so the Security page's session list actually
      // reacts to a password change instead of just showing a toast.
      revokeOtherSessionsForPasswordChange();
      return HttpResponse.json({ message: "Password changed successfully." });
    }),
    http.post(tenantAuth("logout"), async () => {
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
export const PLANS: Plan[] = [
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
    http.get(`${TENANT_API_BASE}/plans`, async () => {
      await applySlowScenario();
      if (getScenario() === "errors") return rotatingError("plans-list");
      return HttpResponse.json(PLANS);
    }),
  ];
}

/**
 * GET /permissions/catalog + GET /me/permissions (docs/backend-gaps.md
 * gap #3) — doesn't exist on the tenant API yet. The "staff-view" scenario
 * drives a reduced EffectivePermissions (no reports access in particular)
 * so permission-gated UI can actually be exercised; every other scenario
 * gets the full/"owner" set.
 */
const PERMISSION_CATALOG: PermissionCatalog = {
  resources: [
    {
      key: "products",
      label: "Products",
      actions: [
        { key: "view", label: "View" },
        { key: "create", label: "Create" },
        { key: "edit", label: "Edit" },
        { key: "delete", label: "Delete" },
      ],
    },
    {
      key: "categories",
      label: "Categories",
      actions: [
        { key: "view", label: "View" },
        { key: "create", label: "Create" },
        { key: "edit", label: "Edit" },
        { key: "delete", label: "Delete" },
      ],
    },
    {
      key: "stock",
      label: "Stock",
      actions: [
        { key: "view", label: "View" },
        { key: "create", label: "Record movement" },
      ],
    },
    {
      key: "invoices",
      label: "Invoices",
      actions: [
        { key: "view", label: "View" },
        { key: "create", label: "Create" },
        { key: "edit", label: "Edit" },
        { key: "delete", label: "Delete" },
        { key: "edit_price", label: "Override line price at sale" },
        { key: "cancel", label: "Cancel invoice" },
      ],
    },
    {
      key: "khata",
      label: "Khata",
      actions: [
        { key: "view", label: "View" },
        { key: "adjust", label: "Record refund / adjustment" },
      ],
    },
    {
      key: "purchases",
      label: "Purchases",
      actions: [
        { key: "view", label: "View" },
        { key: "create", label: "Create" },
        { key: "edit", label: "Edit" },
      ],
    },
    {
      key: "customers",
      label: "Customers",
      actions: [
        { key: "view", label: "View" },
        { key: "create", label: "Create" },
        { key: "edit", label: "Edit" },
      ],
    },
    {
      key: "suppliers",
      label: "Suppliers",
      actions: [
        { key: "view", label: "View" },
        { key: "create", label: "Create" },
        { key: "edit", label: "Edit" },
        { key: "adjust", label: "Record manual adjustment" },
      ],
    },
    {
      key: "expenses",
      label: "Expenses",
      actions: [
        { key: "view", label: "View" },
        { key: "create", label: "Create" },
        { key: "edit", label: "Edit" },
      ],
    },
    {
      key: "reports",
      label: "Reports",
      actions: [{ key: "view", label: "View" }],
    },
    {
      key: "staff",
      label: "Staff",
      actions: [
        { key: "view", label: "View" },
        { key: "create", label: "Create" },
        { key: "edit", label: "Edit" },
        { key: "delete", label: "Delete" },
      ],
    },
    {
      key: "settings",
      label: "Settings",
      actions: [
        { key: "view", label: "View" },
        { key: "edit", label: "Edit" },
      ],
    },
  ],
};

const STAFF_VIEW_PERMISSIONS: EffectivePermissions = {
  products: ["view"],
  categories: ["view"],
  stock: ["view", "create"],
  invoices: ["view", "create"],
  khata: ["view"],
  purchases: [],
  customers: ["view", "create"],
  suppliers: [],
  expenses: ["view", "create"],
  reports: [],
  staff: [],
  settings: [],
};

function permissionsHandlers(): RequestHandler[] {
  return [
    http.get(`${TENANT_API_BASE}/permissions/catalog`, async () => {
      await applySlowScenario();
      return HttpResponse.json(PERMISSION_CATALOG);
    }),
    http.get(`${TENANT_API_BASE}/me/permissions`, async () => {
      await applySlowScenario();
      if (getScenario() === "staff-view") {
        return HttpResponse.json(STAFF_VIEW_PERMISSIONS);
      }
      const full: EffectivePermissions = Object.fromEntries(
        PERMISSION_CATALOG.resources.map((r) => [r.key, r.actions.map((a) => a.key)]),
      );
      return HttpResponse.json(full);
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

function hoursAgoIso(hours: number): string {
  return new Date(Date.now() - hours * 60 * 60 * 1000).toISOString();
}

/**
 * Phase 8: realistic spread across every category the notifications
 * page/bell filter on (src/features/notifications/categories.ts) —
 * security, billing, stock, bills, invites, system — mixed read/unread,
 * spanning "today" and "earlier" so the dropdown's grouping has both to
 * show. Persisted (mock-db.ts) so mark-read/mark-all-read survive a
 * reload instead of resetting every GET.
 */
function buildSeededNotifications(): MockNotification[] {
  return [
    { id: "notif-1", workspaceType: "BUSINESS", workspaceId: "biz-1", eventType: "LOW_STOCK", title: "Low stock alert", body: "Wai Wai Noodles is running low (8 left).", channel: "IN_APP", readAt: null, createdAt: hoursAgoIso(1) },
    { id: "notif-2", workspaceType: null, workspaceId: null, eventType: "LOGIN_NEW_DEVICE", title: "New device login", body: "A new login to your account was detected from Chrome on Android, Kathmandu.", channel: "IN_APP", readAt: null, createdAt: hoursAgoIso(3) },
    { id: "notif-3", workspaceType: "BUSINESS", workspaceId: "biz-1", eventType: "PAYMENT_RECEIVED", title: "Payment received", body: "Rs 2,499 received for invoice INV-0045.", channel: "IN_APP", readAt: null, createdAt: hoursAgoIso(6) },
    { id: "notif-4", workspaceType: "FAMILY", workspaceId: "fam-1", eventType: "BILL_DUE_SOON", title: "Bill due soon", body: "NEA Electricity (Rs 2,650) is due in 3 days.", channel: "IN_APP", readAt: null, createdAt: hoursAgoIso(10) },
    { id: "notif-5", workspaceType: "BUSINESS", workspaceId: "biz-1", eventType: "STAFF_INVITE_ACCEPTED", title: "Staff invite accepted", body: "Kabita Rai accepted your invite to join as Cashier.", channel: "IN_APP", readAt: hoursAgoIso(20), createdAt: hoursAgoIso(22) },
    { id: "notif-6", workspaceType: null, workspaceId: null, eventType: "PASSWORD_CHANGE", title: "Password changed", body: "Your password was changed. Every other session was signed out.", channel: "IN_APP", readAt: hoursAgoIso(28), createdAt: hoursAgoIso(29) },
    { id: "notif-7", workspaceType: "BUSINESS", workspaceId: "biz-1", eventType: "OUT_OF_STOCK", title: "Out of stock", body: "Cooking Oil 1L is now out of stock.", channel: "IN_APP", readAt: hoursAgoIso(30), createdAt: hoursAgoIso(33) },
    { id: "notif-8", workspaceType: null, workspaceId: null, eventType: "TRIAL_ENDING_REMINDER", title: "Your trial is ending soon", body: "Your free trial ends in 3 days. Upgrade now to keep your current limits.", channel: "IN_APP", readAt: hoursAgoIso(40), createdAt: hoursAgoIso(44) },
    { id: "notif-9", workspaceType: "BUSINESS", workspaceId: "biz-1", eventType: "PAYMENT_FAILED", title: "Payment failed", body: "Your Rs 2,499 payment for the Pro plan didn't go through — insufficient balance in eSewa wallet.", channel: "IN_APP", readAt: hoursAgoIso(58), createdAt: hoursAgoIso(60) },
    { id: "notif-10", workspaceType: "FAMILY", workspaceId: "fam-1", eventType: "FAMILY_INVITE_ACCEPTED", title: "Family invite accepted", body: "Kamala Shrestha linked her account to Shrestha Pariwar.", channel: "IN_APP", readAt: hoursAgoIso(70), createdAt: hoursAgoIso(72) },
    { id: "notif-11", workspaceType: null, workspaceId: null, eventType: "WELCOME", title: "Welcome to HisabKitab", body: "Set up your first business or family workspace to get started.", channel: "IN_APP", readAt: hoursAgoIso(200), createdAt: hoursAgoIso(205) },
    { id: "notif-12", workspaceType: "BUSINESS", workspaceId: "biz-1", eventType: "BILL_OVERDUE", title: "Bill overdue", body: "School fees (Rs 14,500) is overdue by 2 days.", channel: "IN_APP", readAt: hoursAgoIso(2), createdAt: hoursAgoIso(4) },
  ];
}

const persistedNotifications = loadJSON<MockNotification[]>(NOTIFICATIONS_KEY);
const notificationsState = { items: persistedNotifications ?? buildSeededNotifications() };
const scheduleSaveNotifications = debouncedSave(NOTIFICATIONS_KEY, () => notificationsState.items);

interface MockSubscriptionMe {
  plan: { id: string; type: string; name: string };
  status: "active" | "trial" | "expired" | "cancelled";
  billingCycle: "monthly" | "yearly";
  startsAt: string;
  expiresAt: string;
  usage: Record<string, { used: number; limit: number | null }>;
  features: Record<FeatureKey, boolean>;
  scheduledDowngrade: ScheduledDowngrade | null;
}

/**
 * Copied exactly from server/scripts/seed-plans.ts's FEATURES table
 * (docs/backend-gaps.md gap #17) — keep these two in sync by hand if the
 * real seed ever changes, there's no shared source to import across repos.
 */
const FEATURES_BY_PLAN: Record<"free" | "basic" | "pro" | "enterprise", Record<FeatureKey, boolean>> = {
  free: { family_module_enabled: true, reports_enabled: false, export_enabled: false },
  basic: { family_module_enabled: true, reports_enabled: true, export_enabled: false },
  pro: { family_module_enabled: true, reports_enabled: true, export_enabled: true },
  enterprise: { family_module_enabled: true, reports_enabled: true, export_enabled: true },
};

// Workspaces created through the onboarding flow — persisted (see
// mock-db.ts) so "create a workspace" -> "see it in the switcher" ->
// "open it" -> reload the tab still finds it, instead of only hanging
// together within one in-memory browser session.
interface PersistedWorkspaces {
  businesses: Business[];
  families: Family[];
  biz1Business?: (Business & BusinessSettingsExtra) | null;
}
const persistedWorkspaces = loadJSON<PersistedWorkspaces>(WORKSPACES_KEY);
const createdBusinesses: Business[] = persistedWorkspaces?.businesses ?? [];
const createdFamilies: Family[] = persistedWorkspaces?.families ?? [];

/**
 * biz-1's own Business record — stateful (editable via PATCH, Phase 6's
 * business-settings page) and persisted, unlike the old behaviour where
 * `nepaliBusiness()` regenerated fresh random PAN/phone/address on every
 * single GET. Status/suspendedAt/suspendedReason still come from the
 * global "suspended" scenario at response time (spread on top below),
 * never stored, since that's a dev-toggle, not a saved edit.
 */
const biz1Business: Business & BusinessSettingsExtra =
  persistedWorkspaces?.biz1Business ??
  {
    ...nepaliBusiness({ id: "biz-1", name: SHOP_NAMES[0] }),
    invoiceNumberPrefix: "INV-",
    defaultTaxRate: 13,
    vatRegistered: true,
    invoiceFooterNote: "Thank you for your business!",
    showBsDateOnInvoices: true,
  };

const scheduleWorkspacesSave = debouncedSave(WORKSPACES_KEY, () => ({
  businesses: createdBusinesses,
  families: createdFamilies,
  biz1Business,
}));

/**
 * Read by handlers-invoices.ts/handlers-purchases.ts (a function-body-only
 * import — same safe circular-import pattern already used between
 * handlers-customers.ts and handlers-invoices.ts) so new invoice/purchase
 * numbers use whatever prefix the business-settings page actually saved,
 * instead of a hardcoded "INV-"/"PUR-".
 */
export function getBusinessInvoicePrefix(businessId: string): string {
  if (businessId === "biz-1") return biz1Business.invoiceNumberPrefix || "INV-";
  const business = createdBusinesses.find((b) => b.id === businessId) as (Business & Partial<BusinessSettingsExtra>) | undefined;
  return business?.invoiceNumberPrefix || "INV-";
}

/** Read by handlers-staff.ts/handlers-family-members.ts when building an invite's display context. */
export function getBusinessName(businessId: string): string {
  if (businessId === "biz-1") return biz1Business.name;
  return createdBusinesses.find((b) => b.id === businessId)?.name ?? "this business";
}

export function getFamilyName(familyId: string): string {
  if (familyId === "fam-1") return "Shrestha Pariwar";
  return createdFamilies.find((f) => f.id === familyId)?.name ?? "this family";
}

/**
 * Phase 8 gap #39 — `GET /businesses`/`GET /families` return bare
 * entities today, with no field saying what role the CALLER holds in
 * that workspace. `myRole` here is this mock's target addition, derived
 * from dev-only toggles (the "staff-view" scenario; the family
 * workspace's "view as" role) that stand in for "the caller is actually
 * a non-owner member" — a real backend would derive it from the
 * authenticated user's own Staff/FamilyMember row instead.
 */
function businessMyRole(): "Owner" | "Manager" {
  return getScenario() === "staff-view" ? "Manager" : "Owner";
}
function familyMyRole(): "Owner" | "Member" {
  return getFamilyViewRole() === "admin" ? "Owner" : "Member";
}

function workspaceSwitcherHandlers(): RequestHandler[] {
  return [
    http.get(`${TENANT_API_BASE}/businesses`, async () => {
      await applySlowScenario();
      const scenario = getScenario();
      if (scenario === "errors") return rotatingError("businesses-list");
      if (scenario === "empty") return HttpResponse.json([...createdBusinesses]);

      const suspended = scenario === "suspended";
      return HttpResponse.json([
        {
          ...biz1Business,
          status: suspended ? "SUSPENDED" : "ACTIVE",
          suspendedAt: suspended ? daysAgoIso(2) : null,
          suspendedReason: suspended ? "ACCOUNT_DELETED" : null,
          myRole: businessMyRole(),
        },
        ...createdBusinesses.map((b) => ({ ...b, myRole: "Owner" as const })),
      ]);
    }),
    http.post(`${TENANT_API_BASE}/businesses`, async ({ request }) => {
      await applySlowScenario();
      if (getScenario() === "errors") {
        return validationError({ name: "A business with this name may already exist." });
      }
      const body = (await request.json()) as { name: string };
      const business: Business & BusinessSettingsExtra = {
        ...nepaliBusiness({ name: body.name }),
        invoiceNumberPrefix: "INV-",
        defaultTaxRate: 13,
        vatRegistered: false,
        invoiceFooterNote: "Thank you for your business!",
        showBsDateOnInvoices: true,
      };
      createdBusinesses.push(business);
      scheduleWorkspacesSave();
      return HttpResponse.json(business, { status: 201 });
    }),
    http.get(`${TENANT_API_BASE}/businesses/:id`, async ({ params }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return rotatingError("business-one");
      const id = String(params.id);
      const suspended = getScenario() === "suspended";
      if (id === "biz-1") {
        return HttpResponse.json({
          ...biz1Business,
          status: suspended ? "SUSPENDED" : "ACTIVE",
          suspendedAt: suspended ? daysAgoIso(2) : null,
          suspendedReason: suspended ? "ACCOUNT_DELETED" : null,
          myRole: businessMyRole(),
        });
      }
      const existing = createdBusinesses.find((b) => b.id === id);
      if (existing) return HttpResponse.json({ ...existing, myRole: "Owner" as const });
      return HttpResponse.json(
        { statusCode: 404, message: "Business not found" },
        { status: 404 },
      );
    }),
    http.patch(`${TENANT_API_BASE}/businesses/:id`, async ({ params, request }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return validationError({ name: "Enter a valid business name." });
      const id = String(params.id);
      const body = (await request.json().catch(() => ({}))) as Partial<Business & BusinessSettingsExtra>;

      if (id === "biz-1") {
        if (body.panNumber && !/^\d{9}$/.test(body.panNumber)) {
          return validationError({ panNumber: "PAN must be exactly 9 digits." });
        }
        Object.assign(biz1Business, body);
        scheduleWorkspacesSave();
        return HttpResponse.json(biz1Business);
      }
      const existing = createdBusinesses.find((b) => b.id === id);
      if (!existing) return HttpResponse.json({ statusCode: 404, message: "Business not found" }, { status: 404 });
      Object.assign(existing, body);
      scheduleWorkspacesSave();
      return HttpResponse.json(existing);
    }),

    http.get(`${TENANT_API_BASE}/families`, async () => {
      await applySlowScenario();
      const scenario = getScenario();
      if (scenario === "errors") return rotatingError("families-list");
      if (scenario === "empty") return HttpResponse.json([...createdFamilies]);

      const suspended = scenario === "suspended";
      return HttpResponse.json([
        {
          ...nepaliFamily({
            id: "fam-1",
            name: "Shrestha Pariwar",
            status: suspended ? "SUSPENDED" : "ACTIVE",
            suspendedAt: suspended ? daysAgoIso(2) : null,
            suspendedReason: suspended ? "ACCOUNT_DELETED" : null,
          }),
          myRole: familyMyRole(),
        },
        ...createdFamilies.map((f) => ({ ...f, myRole: "Owner" as const })),
      ]);
    }),
    http.post(`${TENANT_API_BASE}/families`, async ({ request }) => {
      await applySlowScenario();
      if (getScenario() === "errors") {
        return validationError({ name: "A family with this name may already exist." });
      }
      const body = (await request.json()) as { name: string };
      const family = nepaliFamily({ name: body.name });
      createdFamilies.push(family);
      scheduleWorkspacesSave();
      return HttpResponse.json(family, { status: 201 });
    }),
    http.get(`${TENANT_API_BASE}/families/:id`, async ({ params }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return rotatingError("family-one");
      const id = String(params.id);
      const suspended = getScenario() === "suspended";
      if (id === "fam-1") {
        return HttpResponse.json({
          ...nepaliFamily({
            id: "fam-1",
            name: "Shrestha Pariwar",
            status: suspended ? "SUSPENDED" : "ACTIVE",
            suspendedAt: suspended ? daysAgoIso(2) : null,
            suspendedReason: suspended ? "ACCOUNT_DELETED" : null,
          }),
          myRole: familyMyRole(),
        });
      }
      const existingFamily = createdFamilies.find((f) => f.id === id);
      if (existingFamily) return HttpResponse.json({ ...existingFamily, myRole: "Owner" as const });
      return HttpResponse.json(
        { statusCode: 404, message: "Family not found" },
        { status: 404 },
      );
    }),

    // gap #39 — no real "leave workspace" endpoint exists for a non-owner
    // member either. fam-1/biz-1 are fixed demo seeds (the "view as"
    // toggles that make them show as non-Owner exist specifically so
    // every other page keeps working) so this acknowledges the leave
    // rather than actually removing the workspace from the list.
    http.post(`${TENANT_API_BASE}/businesses/:id/leave`, async () => {
      await applySlowScenario();
      if (getScenario() === "errors") return rotatingError("business-leave");
      return HttpResponse.json({ message: "You've left this business." });
    }),
    http.post(`${TENANT_API_BASE}/families/:id/leave`, async () => {
      await applySlowScenario();
      if (getScenario() === "errors") return rotatingError("family-leave");
      return HttpResponse.json({ message: "You've left this family." });
    }),

    http.get(`${TENANT_API_BASE}/notifications/unread-count`, async () => {
      await applySlowScenario();
      const scenario = getScenario();
      if (scenario === "errors") return rotatingError("unread-count");
      const count = scenario === "empty" ? 0 : notificationsState.items.filter((n) => !n.readAt).length;
      return HttpResponse.json({ count });
    }),
    http.get(`${TENANT_API_BASE}/notifications`, async ({ request }) => {
      await applySlowScenario();
      const scenario = getScenario();
      if (scenario === "errors") return rotatingError("notifications-list");

      const url = new URL(request.url);
      const page = Math.max(1, Number(url.searchParams.get("page") ?? 1) || 1);
      const limit = Math.max(1, Number(url.searchParams.get("limit") ?? 20) || 20);

      const all = scenario === "empty" ? [] : notificationsState.items;
      const sorted = [...all].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      const data = sorted.slice((page - 1) * limit, (page - 1) * limit + limit);
      return HttpResponse.json({ data, meta: { page, limit, total: sorted.length } });
    }),
    http.patch(`${TENANT_API_BASE}/notifications/:id/read`, async ({ params }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return rotatingError("notification-read");
      const n = notificationsState.items.find((item) => item.id === params.id);
      if (!n) return HttpResponse.json({ statusCode: 404, message: "Notification not found" }, { status: 404 });
      n.readAt = n.readAt ?? new Date().toISOString();
      scheduleSaveNotifications();
      return HttpResponse.json({ message: "Marked as read." });
    }),
    http.post(`${TENANT_API_BASE}/notifications/read-all`, async () => {
      await applySlowScenario();
      if (getScenario() === "errors") return rotatingError("notifications-read-all");
      const now = new Date().toISOString();
      for (const n of notificationsState.items) n.readAt = n.readAt ?? now;
      scheduleSaveNotifications();
      return HttpResponse.json({ message: "All notifications marked as read." });
    }),

    http.get(`${TENANT_API_BASE}/subscription/me`, async () => {
      await applySlowScenario();
      const scenario = getScenario();
      if (scenario === "errors") return rotatingError("subscription-me");
      if (scenario === "suspended") return accountSuspendedError();

      const now = Date.now();
      const trialEnding = scenario === "trial-ending";
      const planLimit = scenario === "plan-limit";
      const usageHigh = scenario === "usage-high";
      const scheduledDowngradeDemo = scenario === "scheduled-downgrade";
      const planType: "free" | "basic" | "pro" =
        planLimit || trialEnding ? "free" : usageHigh ? "basic" : "pro";
      const planMeta = PLANS.find((p) => p.type === planType)!;

      // Every resource the Phase 8 usage row lists: businesses, families,
      // staff per business, products, invoices this month, storage (MB).
      // "plan-limit" sits exactly at 100% (the pre-existing scenario,
      // unchanged); "usage-high" sits in the 80-95% amber/red band so the
      // billing page's progress bars and the "usage at 90%+" banner have
      // something to show without also triggering the hard plan-limit block.
      const usage: MockSubscriptionMe["usage"] = planLimit
        ? {
            business: { used: 1, limit: 1 },
            family: { used: 1, limit: 1 },
            staff: { used: 1, limit: 1 },
            product: { used: 30, limit: 30 },
            invoicesThisMonth: { used: 20, limit: 20 },
            storageMb: { used: 100, limit: 100 },
          }
        : usageHigh
          ? {
              business: { used: 1, limit: 1 },
              family: { used: 1, limit: 1 },
              staff: { used: 3, limit: 3 },
              product: { used: 462, limit: 500 },
              invoicesThisMonth: { used: 279, limit: 300 },
              storageMb: { used: 920, limit: 1000 },
            }
          : {
              business: { used: 1, limit: null },
              family: { used: 1, limit: null },
              staff: { used: 3, limit: null },
              product: { used: 148, limit: null },
              invoicesThisMonth: { used: 42, limit: null },
              storageMb: { used: 310, limit: null },
            };

      const basicPlan = PLANS.find((p) => p.type === "basic")!;
      const scheduledDowngrade: ScheduledDowngrade | null = scheduledDowngradeDemo
        ? {
            planId: basicPlan.id,
            planType: "basic",
            planName: basicPlan.name,
            billingCycle: "monthly",
            effectiveAt: new Date(now + 15 * 24 * 60 * 60 * 1000).toISOString(),
          }
        : getScheduledDowngrade();

      const body: MockSubscriptionMe = {
        plan: { id: planMeta.id, type: planMeta.type, name: planMeta.name },
        status: trialEnding ? "trial" : "active",
        billingCycle: "monthly",
        startsAt: daysAgoIso(trialEnding ? 11 : 60),
        expiresAt: new Date(
          now + (trialEnding ? 3 : 300) * 24 * 60 * 60 * 1000,
        ).toISOString(),
        usage,
        features:
          scenario === "no-family-module"
            ? { ...FEATURES_BY_PLAN[planType], family_module_enabled: false }
            : FEATURES_BY_PLAN[planType],
        scheduledDowngrade,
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
    http.all(`${TENANT_API_BASE}/businesses/:businessId/*`, maybeSuspend),
    http.all(`${TENANT_API_BASE}/families/:familyId/*`, maybeSuspend),
  ];
}

export const handlers: RequestHandler[] = [
  // Registration order no longer matters for correctness — every handler
  // below matches its own absolute origin (api-base.ts), so a tenant and
  // an admin handler can never both match the same request regardless of
  // which is registered first. Admin handlers are still listed first
  // simply to keep the admin surface grouped together at the top.
  ...adminAuthHandlers(),
  ...adminAccountsHandlers(),
  ...adminDashboardHandlers(),
  ...adminAuditLogHandlers(),
  ...adminWorkspacesHandlers(),
  ...adminSubscriptionsHandlers(),
  ...adminPlansHandlers(),
  ...adminPaymentsHandlers(),
  ...adminAdminsHandlers(),
  ...adminSystemHandlers(),
  ...workspaceSwitcherHandlers(),
  ...globalSuspensionGate(),
  ...authHandlers(),
  ...plansHandlers(),
  ...permissionsHandlers(),
  // Stateful overrides for products/categories/stock/dashboard/customers/
  // khata/invoices — must come before the leftover generated spreads below
  // so they win the match (MSW uses the first registered handler for a
  // given route).
  ...businessHandlers(),
  ...customersAndKhataHandlers(),
  ...invoicesAndItemsHandlers(),
  ...suppliersHandlers(),
  ...purchasesHandlers(),
  ...expensesHandlers(),
  ...staffHandlers(),
  ...auditLogHandlers(),
  ...reportsHandlers(),
  ...familyMembersHandlers(),
  ...familyIncomeHandlers(),
  ...familyExpensesHandlers(),
  ...budgetsHandlers(),
  ...billsHandlers(),
  ...loansHandlers(),
  ...savingsGoalsHandlers(),
  ...allowancesHandlers(),
  ...familyDashboardHandlers(),
  ...familyReportsHandlers(),
  ...billingHandlers(),
  ...invitesHandlers(),
  ...searchHandlers(),
  ...securityHandlers(),
  ...getAuthMock(),
  ...getBusinessesMock(),
  ...getFamiliesMock(),
  ...getAllowancesMock(),
  ...getAuditLogsMock(),
  ...getBillsMock(),
  ...getBudgetsMock(),
  ...getExpensesMock(),
  ...getFamilyExpensesMock(),
  ...getFamilyIncomeMock(),
  ...getFamilyMembersMock(),
  ...getGoalContributionsMock(),
  ...getHealthMock(),
  ...getInvoiceItemsMock(),
  ...getLoansMock(),
  ...getPermissionsMock(),
  ...getPurchaseItemsMock(),
  ...getSavingsGoalsMock(),
  ...getStaffMock(),
  ...getSubscriptionMock(),
];
