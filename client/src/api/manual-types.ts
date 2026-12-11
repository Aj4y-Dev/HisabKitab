/**
 * Response shapes for backend routes that don't declare a Swagger
 * response type (orval generates `void` for these — see
 * client/docs/backend-gaps.md "Missing @ApiResponse types"). Every
 * shape here is verified against server/docs/frontend-changes.md /
 * backend-overview.md, not guessed. Cast a hook's `data` through these
 * where the generated type is `void`/`unknown`.
 */

export interface Notification {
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

export interface PaginatedNotifications {
  data: Notification[];
  meta: { page: number; limit: number; total: number };
}

export interface UnreadCount {
  count: number;
}

/**
 * Mirrors server/src/plans/enums/index.ts's FeatureKey exactly (string
 * values included) — an on/off gate per plan, distinct from the numeric
 * resource limits in `usage`.
 */
export type FeatureKey = "family_module_enabled" | "reports_enabled" | "export_enabled";

/** docs/backend-gaps.md gap #17 — the real endpoint doesn't return this yet. */
export interface SubscriptionMe {
  plan: { id: string; type: string; name: string };
  status: "active" | "trial" | "expired" | "cancelled";
  billingCycle: "monthly" | "yearly";
  startsAt: string;
  expiresAt: string;
  usage: Record<string, { used: number; limit: number | null }>;
  features: Record<FeatureKey, boolean>;
}

export interface AuthSession {
  accessToken: string;
  user: { id: string; email: string | null; phone: string | null; fullName: string | null };
}

export interface ApiMessage {
  message: string;
}

/** POST /auth/register, POST /auth/resend-otp (server/docs/frontend-changes.md Phase 1). */
export interface RegisterResponse {
  message: string;
  registrationToken: string;
}

/** POST /auth/verify-otp — fresh registrationToken + where to go next. */
export interface VerifyOtpResponse {
  message: string;
  registrationToken: string;
  nextStep: "choose-plan";
}

/**
 * POST /auth/choose-plan. Despite the endpoint's name, the request body
 * is `{ registrationToken, tenantType: "business" | "family" }` (see
 * ChoosePlanDto) — this step picks which kind of workspace the account
 * is for, not a pricing plan. Every account gets a 14-day Free trial
 * automatically regardless (server/docs/backend-overview.md,
 * "Entitlements & plans"); real plan/pricing selection happens later,
 * separately, via the Pricing page + billing checkout.
 */
export interface ChoosePlanResponse {
  message: string;
  registrationToken: string;
  nextStep: "set-password";
}

/**
 * GET /plans (public) — client/docs/backend-gaps.md gap #1. Doesn't
 * exist on the tenant API yet (plans are currently admin-managed only);
 * mocked to this target shape so the Pricing page can be built now and
 * swapped to a real orval hook with zero UI changes once it ships.
 */
export interface Plan {
  id: string;
  type: "free" | "basic" | "pro" | "enterprise";
  name: string;
  slug: string;
  priceMonthly: number;
  priceYearly: number;
  entitlements: {
    maxBusinesses: number;
    maxStaffPerBusiness: number;
    maxProductsPerBusiness: number;
    maxInvoicesPerMonth: number;
  };
  features: string[];
  isPopular?: boolean;
}

/** GET /permissions/catalog (backend-gaps.md gap #3). */
export interface PermissionCatalog {
  resources: {
    key: string;
    label: string;
    actions: { key: string; label: string }[];
  }[];
}

/** GET /me/permissions?businessId= (backend-gaps.md gap #3). */
export type EffectivePermissions = Record<string, string[]>;

/**
 * Business + three mock-only additions beyond the generated `Business`
 * model — backend-gaps.md gap #7 (`invoiceNumberPrefix`, `defaultTaxRate`,
 * both confirmed real but not yet in the generated client) plus
 * `vatRegistered` (a genuinely new, undocumented addition — the generated
 * `Business` has `vatNumber` but no boolean toggle for whether the
 * business is actually VAT-registered, which the print-invoice "Tax
 * Invoice" vs "Invoice" heading and the Settings page's toggle both need).
 */
export interface BusinessSettingsExtra {
  invoiceNumberPrefix: string;
  defaultTaxRate: number;
  vatRegistered: boolean;
  invoiceFooterNote: string;
  showBsDateOnInvoices: boolean;
}

/**
 * GET /businesses/:businessId/suppliers/:supplierId/ledger —
 * backend-gaps.md gap #4. Real shape confirmed except `type` also
 * includes "adjustment" and `reference` is always a fallback string.
 */
export interface SupplierLedgerEntry {
  id: string;
  date: string;
  type: "purchase" | "payment" | "adjustment";
  reference: string;
  debit: number;
  credit: number;
  runningBalance: number;
}

export interface PaginatedSupplierLedger {
  data: SupplierLedgerEntry[];
  meta: { page: number; limit: number; total: number };
}

/**
 * GET /businesses/:businessId/audit-logs — the route exists
 * (AuditLogControllerFindForBusinessParams) but has no declared Swagger
 * response type (backend-gaps.md gap #10 pattern), so this shape is a
 * reasonable target built for the Phase 6 audit-log page, not confirmed
 * against real responses.
 */
export interface AuditLogEntry {
  id: string;
  businessId: string;
  actorId: string;
  actorName: string;
  action: string;
  actionLabel: string;
  entityType: string;
  entityId: string | null;
  ip: string;
  device: string;
  before?: Record<string, unknown> | null;
  after?: Record<string, unknown> | null;
  createdAt: string;
}

export interface PaginatedAuditLog {
  data: AuditLogEntry[];
  meta: { page: number; limit: number; total: number };
}

/**
 * Staff invite flow — backend-gaps.md gap #2. All three routes are real;
 * types here aren't in the generated client because orval's spec snapshot
 * predates them.
 */
export interface StaffInviteResponse {
  id: string;
  status: "pending";
  invitedAt: string;
}

/**
 * GET /businesses/:businessId/reports?from=&to= — no real endpoint exists
 * yet for this (new gap, see docs/backend-gaps.md). One aggregate per the
 * same "single endpoint, not client composition" rule as the dashboard
 * (gap #13) and stock log (gap #5), so every report tab agrees with the
 * dashboard/invoices/purchases/expenses for the same range by construction
 * (computed from the same dataset, not recomputed independently).
 */
export interface ReportsSummary {
  range: { from: string; to: string };
  sales: {
    daily: { date: string; cash: number; credit: number; total: number }[];
    weekly: { weekStart: string; cash: number; credit: number; total: number }[];
    monthly: { month: string; cash: number; credit: number; total: number }[];
  };
  products: {
    productId: string;
    name: string;
    unitsSold: number;
    revenue: number;
  }[];
  profitEstimate: {
    revenue: number;
    costOfGoods: number;
    expenses: number;
    estimatedProfit: number;
  };
  costs: {
    productId: string;
    name: string;
    averageCost: number;
    currentSellingPrice: number;
    marginPercent: number;
  }[];
  expensesByCategory: { category: string; total: number }[];
  receivablesAging: {
    customerId: string;
    customerName: string;
    outstanding: number;
    bucket0to30: number;
    bucket31to60: number;
    bucket61to90: number;
    bucket90Plus: number;
  }[];
  payablesBySupplier: {
    supplierId: string;
    supplierName: string;
    outstanding: number;
  }[];
}
