import type { AdminRoleName } from "@/api/admin-types";

/**
 * Mirrors `server/scripts/seed-admin-rbac.ts`'s `PERMISSION_MATRIX` exactly
 * — the real backend enforces this server-side via `AdminPermissionGuard` +
 * `@AdminPermission('resource:action')`, but `GET /admin/v1/auth/me` only
 * returns `roleName`, not an effective-permissions list (see
 * docs/admin-backend-gaps.md gap #1). This constant is the client-side
 * mirror the panel gates UI on; keep it in sync with the seed script by
 * hand until the real `/me` endpoint returns permissions directly.
 *
 * SUPER_ADMIN is handled separately (wildcard — always true) rather than
 * listed here, matching the seed's own `['*', '*']` grant.
 */
const BASE_MATRIX: Record<Exclude<AdminRoleName, "SUPER_ADMIN">, Record<string, string[]>> = {
  SUPPORT: {
    accounts: ["list", "read", "suspend", "reactivate", "force_logout", "send_password_reset", "resend_verification", "delete", "restore"],
    workspaces: ["list", "read"],
    dashboard: ["read"],
    audit: ["read"],
  },
  BILLING: {
    accounts: ["list", "read"],
    subscriptions: ["list", "read", "override", "extend_trial", "cancel"],
    payments: ["list", "read", "refund"],
    plans: ["list", "read"],
    dashboard: ["read"],
  },
  MODERATOR: {
    accounts: ["list", "read"],
    workspaces: ["list", "read", "suspend", "reactivate"],
    audit: ["read"],
  },
  ANALYST: {
    accounts: ["list", "read"],
    workspaces: ["list", "read"],
    dashboard: ["read"],
    audit: ["read"],
    system: ["read"],
  },
};

export function can(role: AdminRoleName, resource: string, action: string): boolean {
  if (role === "SUPER_ADMIN") return true;
  return BASE_MATRIX[role]?.[resource]?.includes(action) ?? false;
}

/** True if the role can do ANY action on the resource — used to decide whether a nav item/section shows at all. */
export function canAny(role: AdminRoleName, resource: string): boolean {
  if (role === "SUPER_ADMIN") return true;
  return (BASE_MATRIX[role]?.[resource]?.length ?? 0) > 0;
}

/**
 * Flattens this matrix to the same "resource:action" string list the
 * real `GET /admin/v1/auth/me` now returns (gap #1, confirmed closed
 * server-side) — used only by the mock `/me` handler so switching the
 * dev "view as role" toolbar reshapes `permissions` the same way a real
 * re-login under a different role would.
 */
export function effectivePermissions(role: AdminRoleName): string[] {
  if (role === "SUPER_ADMIN") return ["*:*"];
  const resources = BASE_MATRIX[role] ?? {};
  return Object.entries(resources).flatMap(([resource, actions]) => actions.map((action) => `${resource}:${action}`));
}
