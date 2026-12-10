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
