/**
 * Hand-authored response/request shapes for the admin API (platform
 * admin panel, `/admin/*` routes).
 *
 * No orval-generated client exists for these yet — the real backend
 * wasn't reachable during this build (see docs/admin-backend-gaps.md),
 * so these are confirmed-real contracts (endpoint paths, DTOs, entity
 * fields) read directly from server/src/admin-*, typed by hand the same
 * way manual-types.ts covers tenant routes that predate their generated
 * hooks. Swap for `src/api/generated/*` with (expected) zero shape
 * changes once a live server is reachable and orval can target an
 * admin-tagged filter of the shared spec — see
 * docs/admin-integration-checklist.md.
 *
 * A field marked "(assumed)" is a reasonable contract this mock
 * invented because the research pass found the endpoint real but didn't
 * have the exact response DTO in hand — confirm these specifically
 * before wiring the real API.
 */

export type AdminRoleName = "SUPER_ADMIN" | "SUPPORT" | "BILLING" | "MODERATOR" | "ANALYST";

export interface AdminProfile {
  id: string;
  email: string;
  fullName: string;
  roleId: string;
  roleName: AdminRoleName;
  mfaEnabled: boolean;
  isActive: boolean;
  lastLoginAt: string | null;
  /**
   * Effective "resource:action" grants for this admin's role — closes
   * docs/admin-backend-gaps.md gap #1 (now server-confirmed real, not
   * assumed): GET /admin/v1/auth/me returns this directly, so
   * src/features/admin-permissions/matrix.ts's hand-maintained mirror
   * is only a mock-layer stand-in, not a permanent client-side copy.
   * SUPER_ADMIN reports a single `"*:*"` wildcard entry rather than
   * every permission enumerated.
   */
  permissions: string[];
}

/** POST /admin/v1/auth/login — (assumed) exact response shape; real backend confirmed to return a 5-min pending-audience token only, never a session. */
export interface AdminLoginResponse {
  pendingToken: string;
  /** false => this admin has never completed MFA enrollment; route to /admin/mfa/setup instead of /admin/mfa. */
  mfaEnabled: boolean;
}

/** POST /admin/v1/auth/setup-mfa (pending token) — real: otplib-generated TOTP secret + otpauthUrl for a QR code. */
export interface AdminSetupMfaResponse {
  secret: string;
  otpauthUrl: string;
}

/** POST /admin/v1/auth/verify-mfa (pending token + 6-digit code) — real access token + httpOnly refresh cookie (not visible to JS; mocked session tracked separately). */
export interface AdminVerifyMfaResponse {
  accessToken: string;
  admin: AdminProfile;
}

export interface AdminAcceptInviteResponse {
  pendingToken: string;
}

export interface AdminInviteDetails {
  email: string;
  roleName: AdminRoleName;
  invitedBy: string;
  expiresAt: string;
  state: "pending" | "expired" | "accepted" | "invalid";
}

/** GET/DELETE /admin/v1/auth/sessions — real, confirmed server-side; mirrors the tenant AccountSessionDto shape exactly (see docs/admin-backend-gaps.md gap #2). */
export interface AdminSessionRow {
  id: string;
  device: string | null;
  ipAddress: string | null;
  lastActiveAt: string;
  createdAt: string;
  isCurrent: boolean;
}

export interface PaginatedResult<T> {
  data: T[];
  meta: { total: number; page: number; limit: number };
}

// ---------------------------------------------------------------------------
// Dashboard

export interface AdminDashboardStats {
  totalAccounts: number;
  signupsLast30Days: number;
  activeAccounts7d: number;
  activeAccounts30d: number;
  activeTrials: number;
  trialToPaidConversionPercent: number;
  mrr: number;
  revenueLast30Days: number;
  failedOrExpiredPaymentsLast30Days: number;
  signupsPerDay: { date: string; count: number }[];
  accountsPerPlan: { planName: string; count: number }[];
  revenuePerDay: { date: string; amount: number }[];
  recentSignups: { id: string; email: string; fullName: string; createdAt: string }[];
  recentFailedPayments: { id: string; orderId: string; accountEmail: string; amount: number; gateway: string; createdAt: string }[];
}

// ---------------------------------------------------------------------------
// Accounts

export type AccountStatus = "active" | "suspended" | "deleted";

export interface AdminAccountRow {
  id: string;
  email: string;
  phone: string | null;
  fullName: string;
  status: AccountStatus;
  planName: string;
  createdAt: string;
  lastLoginAt: string | null;
}

export interface AdminAccountDetail extends AdminAccountRow {
  emailVerified: boolean;
  suspendedAt: string | null;
  suspendedReason: string | null;
  suspendedBy: string | null;
  deletedAt: string | null;
  deletedReason: string | null;
  deletedBy: string | null;
  purgeScheduledFor: string | null;
  workspaces: {
    businesses: { id: string; name: string; status: string; staffCount: number; productCount: number }[];
    families: { id: string; name: string; status: string; memberCount: number }[];
  };
  subscription: {
    id: string;
    planName: string;
    status: string;
    billingCycle: string;
    startsAt: string;
    expiresAt: string;
    events: AdminSubscriptionEvent[];
    payments: AdminPaymentRow[];
  };
  usage: Record<string, { used: number; limit: number | null }>;
  sessions: AdminAccountSessionRow[];
  securityEvents: { id: string; action: string; ipAddress: string | null; device: string | null; createdAt: string }[];
}

export interface AdminAccountSessionRow {
  id: string;
  device: string | null;
  ipAddress: string | null;
  lastActiveAt: string;
  createdAt: string;
}

// ---------------------------------------------------------------------------
// Workspaces

export type WorkspaceStatus = "ACTIVE" | "SUSPENDED";

export interface AdminBusinessRow {
  id: string;
  name: string;
  ownerEmail: string;
  planName: string;
  status: WorkspaceStatus;
  staffCount: number;
  productCount: number;
  createdAt: string;
}

export interface AdminBusinessDetail extends AdminBusinessRow {
  suspendedAt: string | null;
  suspendedReason: string | null;
  suspendedBy: string | null;
  invoiceCount: number;
  customerCount: number;
  supplierCount: number;
}

export interface AdminFamilyRow {
  id: string;
  name: string;
  ownerEmail: string;
  planName: string;
  status: WorkspaceStatus;
  memberCount: number;
  createdAt: string;
}

export interface AdminFamilyDetail extends AdminFamilyRow {
  suspendedAt: string | null;
  suspendedReason: string | null;
  suspendedBy: string | null;
  billCount: number;
  savingsGoalCount: number;
}

// ---------------------------------------------------------------------------
// Subscriptions

export type SubscriptionStatus = "trial" | "active" | "expired" | "cancelled";

export interface AdminSubscriptionRow {
  id: string;
  accountId: string;
  accountEmail: string;
  planName: string;
  status: SubscriptionStatus;
  billingCycle: "monthly" | "yearly";
  startsAt: string;
  expiresAt: string;
}

export interface AdminSubscriptionEvent {
  id: string;
  type: "CREATED" | "PLAN_CHANGED" | "RENEWED" | "TRIAL_EXTENDED" | "CANCELLED" | "EXPIRED";
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface AdminSubscriptionDetail extends AdminSubscriptionRow {
  events: AdminSubscriptionEvent[];
  payments: AdminPaymentRow[];
}

// ---------------------------------------------------------------------------
// Plans

export type AdminPlanType = "free" | "basic" | "pro" | "enterprise";

export interface AdminPlanEntitlement {
  key: string;
  label: string;
  limit: number;
}

export interface AdminPlanFeature {
  key: string;
  label: string;
  enabled: boolean;
}

export interface AdminPlanRow {
  id: string;
  type: AdminPlanType;
  name: string;
  priceMonthly: number;
  priceYearly: number;
  isActive: boolean;
  subscriptionCount: number;
  entitlements: AdminPlanEntitlement[];
  features: AdminPlanFeature[];
}

// ---------------------------------------------------------------------------
// Payments

export type AdminPaymentStatus = "completed" | "pending" | "failed" | "expired" | "refunded";
export type AdminPaymentGateway = "ESEWA" | "KHALTI";

export interface AdminPaymentRow {
  id: string;
  orderId: string;
  gatewayTxnId: string | null;
  accountId: string;
  accountEmail: string;
  planName: string;
  gateway: AdminPaymentGateway;
  amount: number;
  status: AdminPaymentStatus;
  createdAt: string;
  completedAt: string | null;
}

export interface AdminPaymentDetail extends AdminPaymentRow {
  billingCycle: "monthly" | "yearly";
  failureReason: string | null;
  refundedAt: string | null;
  refundReason: string | null;
  keptAccessAfterRefund: boolean | null;
  // Deliberately no `rawVerificationResponse` field — the real
  // AdminPaymentView excludes it, and the admin UI must never render a
  // raw gateway payload even if a mock/endpoint happened to include one.
}

// ---------------------------------------------------------------------------
// Admins (platform_admins)

export type AdminAdminRowStatus = "pending" | "active" | "deactivated";

export interface AdminAdminRow {
  id: string;
  email: string;
  fullName: string;
  roleName: AdminRoleName;
  status: AdminAdminRowStatus;
  mfaEnabled: boolean;
  lastLoginAt: string | null;
  createdAt: string;
  isLastSuperAdmin: boolean;
}

// ---------------------------------------------------------------------------
// Audit log

export type AdminAuditOutcome = "success" | "failure";

export interface AdminAuditLogRow {
  id: string;
  adminId: string;
  adminEmail: string;
  action: string;
  targetType: string | null;
  targetId: string | null;
  outcome: AdminAuditOutcome;
  statusCode: number;
  ipAddress: string | null;
  createdAt: string;
}

export interface AdminAuditLogDetail extends AdminAuditLogRow {
  reason: string | null;
  userAgent: string | null;
  /** Real backend: no mutation handler sets this yet, so this is always null in practice — see docs/admin-backend-gaps.md gap #3. Rendered, never fabricated. */
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
}

// ---------------------------------------------------------------------------
// System / jobs

export type AdminJobRunStatus = "RUNNING" | "SUCCESS" | "FAILED" | "SKIPPED";

export interface AdminJobRow {
  name: string;
  cronExpression: string;
  timezone: "Asia/Kathmandu" | "UTC";
  lastRun: {
    status: AdminJobRunStatus;
    startedAt: string;
    finishedAt: string | null;
    rowsAffected: number | null;
    error: string | null;
    triggeredBy: "schedule" | "manual";
  } | null;
}

export interface AdminSystemHealth {
  databaseOk: boolean;
  failedAuditWrites: number;
  lastSuccessfulRunByJob: Record<string, string | null>;
}
