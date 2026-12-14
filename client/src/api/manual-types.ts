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
  /** Phase 8 gap #33 — null unless a downgrade has been confirmed and is waiting for the current period to end. */
  scheduledDowngrade: ScheduledDowngrade | null;
}

export interface ScheduledDowngrade {
  planId: string;
  planType: "free" | "basic" | "pro" | "enterprise";
  planName: string;
  billingCycle: "monthly" | "yearly";
  effectiveAt: string;
}

/**
 * Phase 8 gap #33 — payment history has no real endpoint
 * (`GET /subscription/payments`). Gateway is the real
 * `CreateCheckoutDtoGateway` enum; status mirrors what `checkoutControllerCheckStatus`
 * (`POST /subscription/payments/:id/check-status`) would resolve a row to.
 */
export type PaymentStatus = "completed" | "pending" | "failed" | "expired" | "refunded";
export type PaymentGateway = "ESEWA" | "KHALTI";

export interface PaymentHistoryEntry {
  id: string;
  orderId: string;
  planId: string;
  planName: string;
  billingCycle: "monthly" | "yearly";
  gateway: PaymentGateway;
  amount: number;
  status: PaymentStatus;
  failureReason: string | null;
  createdAt: string;
  completedAt: string | null;
}

export interface PaginatedPayments {
  data: PaymentHistoryEntry[];
  meta: { page: number; limit: number; total: number };
}

/**
 * Target shape for `POST /subscription/checkout`'s real response, which
 * Swagger leaves untyped (`CheckoutControllerCheckout201 = {[key:string]:unknown}`
 * in the generated client) — gap #33.
 */
export interface CheckoutResponse {
  paymentId: string;
  orderId: string;
  /** Mock-mode stand-in for the real gateway redirect — see the /billing/checkout-redirect page. */
  redirectUrl: string;
  /** e.g. "Your remaining 12 days of Basic will not carry over." — null on a first subscription or a renewal. */
  upgradeWarning: string | null;
}

/** Target shape for `POST /subscription/payments/:id/check-status`'s real (also untyped) response — gap #33. */
export interface CheckStatusResponse {
  status: PaymentStatus;
  plan: { id: string; type: string; name: string } | null;
}

/** `POST /subscription/downgrade` — no real endpoint exists at all yet (gap #33); schedules a plan change for period end, no payment involved. */
export interface DowngradeOverLimitItem {
  resource: string;
  label: string;
  current: number;
  newLimit: number;
}

export interface DowngradePreview {
  targetPlan: { id: string; type: string; name: string };
  effectiveAt: string;
  overLimitItems: DowngradeOverLimitItem[];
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

/**
 * Generalizes gap #2's real `GET /invite/:token` / `POST /invite/:token/accept`
 * (staff invites) to also cover family member link invites (gap #30's
 * `POST /families/:familyId/members/:id/invite`, extended — gap #34) behind
 * the same public page and token shape, so `/invite/[token]` doesn't need to
 * guess which kind of invite it's rendering.
 */
export type InviteType = "staff" | "family_member";
export type InviteState = "pending" | "expired" | "accepted" | "declined" | "invalid" | "wrong-identity" | "already-member";

export interface InviteDetails {
  token: string;
  type: InviteType;
  state: InviteState;
  workspaceId: string;
  workspaceName: string;
  inviterName: string;
  role: string;
  /** Set only when `state` is "wrong-identity" — the invite names a specific email/phone that doesn't match the logged-in account. */
  invitedIdentity: string | null;
  expiresAt: string;
}

/** Phase 8 gap #35 — `GET /businesses/:id/search` / `GET /families/:id/search` don't exist. */
export interface SearchResultItem {
  id: string;
  type: string;
  title: string;
  subtitle: string | null;
  href: string;
}

export interface SearchResultGroup {
  type: string;
  label: string;
  items: SearchResultItem[];
}

export interface SearchResults {
  groups: SearchResultGroup[];
}

/**
 * `GET /auth/sessions` is real (server/src/auth/auth.controller.ts) but not
 * in the generated client yet, and doesn't flag which row is the caller's
 * own session (gap #36) — `isCurrent` here is the target addition.
 */
export interface AccountSessionRow {
  id: string;
  device: string | null;
  ipAddress: string | null;
  lastActiveAt: string;
  createdAt: string;
  isCurrent: boolean;
}

/**
 * Account-level security events — `server/src/audit-logs/entities/audit-log.entity.ts`'s
 * AuditAction enum already has every value the Phase 8 Activity Log page
 * needs (LOGIN, LOGIN_FAILED, LOGIN_NEW_DEVICE, PASSWORD_CHANGE,
 * PASSWORD_RESET, SESSION_REVOKED, EMAIL_CHANGE — rows with workspaceType
 * null), but no endpoint exposes them account-wide the way
 * `GET /businesses/:id/audit-logs` does per-business (gap #37).
 */
export type SecurityEventAction =
  | "LOGIN"
  | "LOGIN_FAILED"
  | "LOGIN_NEW_DEVICE"
  | "PASSWORD_CHANGE"
  | "PASSWORD_RESET"
  | "SESSION_REVOKED"
  | "EMAIL_CHANGE";

export interface SecurityEvent {
  id: string;
  action: SecurityEventAction;
  ipAddress: string | null;
  device: string | null;
  createdAt: string;
}

export interface PaginatedSecurityEvents {
  data: SecurityEvent[];
  meta: { page: number; limit: number; total: number };
}

/**
 * `GET /businesses` / `GET /families` return bare entities with no field
 * for what role the caller holds in that workspace — gap #39. Mocked as
 * a superset `myRole` on each row (`src/mocks/handlers.ts`'s
 * `businessMyRole`/`familyMyRole`); intersect with `Business`/`Family` at
 * the call site, e.g. `business as Business & WorkspaceMyRole`.
 */
export interface WorkspaceMyRole {
  myRole: "Owner" | "Manager" | "Member";
}
