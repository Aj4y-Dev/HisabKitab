import type { AdminRoleName } from "@/api/admin-types";

/**
 * Mirrors `server/scripts/seed-admin-rbac.ts`'s `PERMISSION_MATRIX` exactly
 * — the real backend enforces this server-side via `AdminPermissionGuard` +
 * `@AdminPermission('resource:action')`. `GET /admin/v1/auth/me` now
 * returns effective permissions directly (docs/admin-backend-gaps.md
 * gap #1, closed), so this constant is no longer the client's source of
 * truth for gating UI — `useAdminPermissions()` reads `admin.permissions`
 * from `/me` instead. It survives only as the mock layer's input: the
 * mock `/me` handler computes its `permissions` response from
 * `effectivePermissions()` below, so the dev "view as role" toolbar has
 * something real to flatten per role.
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

/**
 * Flattens this matrix to the same "resource:action" string list the
 * real `GET /admin/v1/auth/me` now returns — used only by the mock
 * `/me` handler so switching the dev "view as role" toolbar reshapes
 * `permissions` the same way a real re-login under a different role
 * would.
 */
export function effectivePermissions(role: AdminRoleName): string[] {
  if (role === "SUPER_ADMIN") return ["*:*"];
  const resources = BASE_MATRIX[role] ?? {};
  return Object.entries(resources).flatMap(([resource, actions]) => actions.map((action) => `${resource}:${action}`));
}

const RESOURCE_LABELS: Record<string, string> = {
  accounts: "Accounts",
  workspaces: "Workspaces",
  subscriptions: "Subscriptions",
  payments: "Payments",
  plans: "Plans",
  dashboard: "Dashboard",
  audit: "Audit Log",
  system: "System",
  admins: "Admins",
};

export function resourceLabel(resource: string): string {
  return RESOURCE_LABELS[resource] ?? resource;
}

/** "accounts:force_logout" -> "Force logout" — underscores to spaces, sentence-cased. */
export function actionLabel(action: string): string {
  const spaced = action.replace(/_/g, " ");
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

/** Groups a flat ["resource:action", ...] permissions list by resource, for display (My Account's permissions list, the invite/change-role previews). SUPER_ADMIN's "*:*" expands to every resource in BASE_MATRIX plus "admins" (SUPER_ADMIN-only, not listed in BASE_MATRIX). */
export function groupPermissionsByResource(permissions: string[]): { resource: string; actions: string[] }[] {
  if (permissions.includes("*:*")) {
    const allResources = new Set(Object.values(BASE_MATRIX).flatMap((r) => Object.keys(r)));
    allResources.add("admins");
    return [...allResources].sort().map((resource) => ({
      resource,
      actions: resource === "admins" ? ["invite", "list", "read", "change_role", "deactivate", "reactivate", "reset_mfa"] : [...new Set(Object.values(BASE_MATRIX).flatMap((r) => r[resource] ?? []))],
    }));
  }
  const byResource = new Map<string, string[]>();
  for (const perm of permissions) {
    const [resource, action] = perm.split(":");
    byResource.set(resource, [...(byResource.get(resource) ?? []), action]);
  }
  return [...byResource.entries()].map(([resource, actions]) => ({ resource, actions }));
}
