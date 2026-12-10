"use client";

import { useQuery } from "@tanstack/react-query";
import { customInstance } from "@/api/axios-instance";
import type { PermissionCatalog, EffectivePermissions } from "@/api/manual-types";

/**
 * GET /permissions/catalog + GET /me/permissions (docs/backend-gaps.md
 * gap #3) — no orval hooks exist since the backend doesn't serve these
 * yet, so these call the shared axios instance directly, same pattern as
 * usePlans. Swap for generated hooks with zero other changes once real.
 */
export function usePermissionCatalog() {
  return useQuery({
    queryKey: ["permissions-catalog"],
    queryFn: () =>
      customInstance<PermissionCatalog>({ url: "/permissions/catalog", method: "GET" }),
    staleTime: Infinity,
  });
}

export function useEffectivePermissions(businessId: string) {
  return useQuery({
    queryKey: ["me-permissions", businessId],
    queryFn: () =>
      customInstance<EffectivePermissions>({
        url: "/me/permissions",
        method: "GET",
        params: { businessId },
      }),
    enabled: !!businessId,
  });
}

/**
 * `can(resource, action)` for gating nav items, buttons, and sections —
 * per backend-gaps.md gap #3, the UI should hide/disable rather than show
 * and fail server-side, so this fails CLOSED (false) until the effective
 * permissions have actually loaded rather than flashing gated content.
 */
export function usePermissions(businessId: string) {
  const { data: effective, isLoading, isError } = useEffectivePermissions(businessId);

  function can(resource: string, action: string): boolean {
    if (!effective) return false;
    return effective[resource]?.includes(action) ?? false;
  }

  return { can, effective, isLoading, isError };
}
