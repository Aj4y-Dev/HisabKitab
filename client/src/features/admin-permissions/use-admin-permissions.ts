"use client";

import { useAdminAuth } from "@/lib/admin-auth-context";
import { can, canAny } from "./matrix";

/**
 * `can(resource, action)` / `canAny(resource)` for gating nav items,
 * pages, and action buttons — fails closed (false) until the admin
 * profile has actually loaded, same "hide/disable rather than show and
 * fail server-side" rule the tenant app's permissions hook follows
 * (client/src/features/permissions/use-permissions.ts).
 */
export function useAdminPermissions() {
  const { admin } = useAdminAuth();

  return {
    role: admin?.roleName ?? null,
    can: (resource: string, action: string) => (admin ? can(admin.roleName, resource, action) : false),
    canAny: (resource: string) => (admin ? canAny(admin.roleName, resource) : false),
  };
}
