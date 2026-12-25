"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ADMIN_API_PREFIX, customInstance } from "@/api/axios-instance";
import type { AdminPlanRow, AdminPlanEntitlement, AdminPlanFeature } from "@/api/admin-types";

const MOCKING_ENABLED = process.env.NEXT_PUBLIC_API_MOCKING === "enabled";

const ENTITLEMENT_KEY_TO_RESOURCE: Record<string, string> = {
  maxBusinesses: "business",
  maxFamilies: "family",
  maxStaffPerBusiness: "staff",
  maxProductsPerBusiness: "product",
  maxInvoicesPerMonth: "invoice_monthly",
};

function toBackendEntitlements(entitlements: AdminPlanEntitlement[]) {
  return entitlements
    .map((e) => {
      const resource = ENTITLEMENT_KEY_TO_RESOURCE[e.key] ?? e.key;
      if (e.limit === null || e.limit < 0) return { resource, unlimited: true };
      return { resource, limit: e.limit };
    })
    .filter((e) =>
      ["business", "family", "staff", "product", "invoice_monthly"].includes(e.resource),
    );
}

function toBackendFeatures(features: AdminPlanFeature[]) {
  return features
    .map((f) => ({ feature: f.key, enabled: Boolean(f.enabled) }))
    .filter((f) =>
      ["family_module_enabled", "reports_enabled", "export_enabled"].includes(f.feature),
    );
}

export function useAdminPlansList() {
  return useQuery({
    queryKey: ["admin-plans"],
    queryFn: () => customInstance<AdminPlanRow[]>({ url: `${ADMIN_API_PREFIX}/plans`, method: "GET" }),
  });
}

export function useAdminPlan(id: string) {
  return useQuery({
    queryKey: ["admin-plans", "one", id],
    queryFn: () => customInstance<AdminPlanRow>({ url: `${ADMIN_API_PREFIX}/plans/${id}`, method: "GET" }),
    enabled: !!id,
  });
}

export interface AdminPlanImpact {
  activeSubscriberCount: number;
  overageByEntitlement: Record<string, number>;
  trackedEntitlements: string[];
}

export function useAdminPlanPreviewImpact(id: string) {
  return useMutation({
    mutationFn: (entitlements: AdminPlanEntitlement[]) =>
      customInstance<AdminPlanImpact>({ url: `${ADMIN_API_PREFIX}/plans/${id}/preview-impact`, method: "POST", data: { entitlements } }),
  });
}

export interface AdminPlanCreateInput {
  type?: "free" | "basic" | "pro" | "enterprise";
  name: string;
  priceMonthly: number;
  priceYearly: number;
  isPublic: boolean;
  entitlements: AdminPlanEntitlement[];
  features: AdminPlanFeature[];
}

export function useAdminPlanCreate() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: AdminPlanCreateInput) =>
      customInstance<AdminPlanRow>({
        url: `${ADMIN_API_PREFIX}/plans`,
        method: "POST",
        data: MOCKING_ENABLED
          ? data
          : {
              ...(data.type ? { type: data.type } : {}),
              name: data.name,
              priceMonthly: data.priceMonthly,
              priceYearly: data.priceYearly,
              entitlements: toBackendEntitlements(data.entitlements),
              features: toBackendFeatures(data.features),
            },
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["admin-plans"] }),
  });
}

export interface AdminPlanUpdateInput {
  reason: string;
  priceMonthly: number;
  priceYearly: number;
  isPublic: boolean;
  entitlements: AdminPlanEntitlement[];
  features: AdminPlanFeature[];
}

export function useAdminPlanUpdate(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: AdminPlanUpdateInput) =>
      customInstance<AdminPlanRow>({
        url: `${ADMIN_API_PREFIX}/plans/${id}`,
        method: "PATCH",
        data: MOCKING_ENABLED
          ? data
          : {
              priceMonthly: data.priceMonthly,
              priceYearly: data.priceYearly,
              entitlements: toBackendEntitlements(data.entitlements),
              features: toBackendFeatures(data.features),
            },
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["admin-plans"] }),
  });
}

export function useAdminPlanDeactivate(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (reason: string) =>
      customInstance<AdminPlanRow>({
        url: `${ADMIN_API_PREFIX}/plans/${id}/deactivate`,
        method: "POST",
        ...(MOCKING_ENABLED ? { data: { reason } } : {}),
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["admin-plans"] }),
  });
}
