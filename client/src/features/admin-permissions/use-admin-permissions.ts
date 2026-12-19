"use client";

import { useAdminAuth } from "@/lib/admin-auth-context";

/**
 * `can(resource, action)` / `canAny(resource)` for gating nav items,
 * pages, and action buttons — reads the real `permissions` array `GET
 * /admin/v1/auth/me` now returns directly (docs/admin-backend-gaps.md
 * gap #1, closed server-side), rather than a hand-maintained
 * role→permission mirror. SUPER_ADMIN's wildcard reports as a single
 * `"*:*"` entry, same special-case the backend's own guard applies.
 * Fails closed (false) until the admin profile has actually loaded,
 * same "hide/disable rather than show and fail server-side" rule the
 * tenant app's permissions hook follows
 * (client/src/features/permissions/use-permissions.ts).
 */
export function useAdminPermissions() {
  const { admin } = useAdminAuth();
  const permissions = admin?.permissions ?? [];
  const hasWildcard = permissions.includes("*:*");

  return {
    role: admin?.roleName ?? null,
    can: (resource: string, action: string) => hasWildcard || permissions.includes(`${resource}:${action}`),
    canAny: (resource: string) => hasWildcard || permissions.some((p) => p.startsWith(`${resource}:`)),
  };
}
