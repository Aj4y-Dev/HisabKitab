"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { customInstance } from "@/api/axios-instance";
import type { AdminPlanRow, AdminPlanEntitlement, AdminPlanFeature } from "@/api/admin-types";

export function useAdminPlansList() {
  return useQuery({
    queryKey: ["admin-plans"],
    queryFn: () => customInstance<AdminPlanRow[]>({ url: "/admin/v1/plans", method: "GET" }),
  });
}

export function useAdminPlan(id: string) {
  return useQuery({
    queryKey: ["admin-plans", "one", id],
    queryFn: () => customInstance<AdminPlanRow>({ url: `/admin/v1/plans/${id}`, method: "GET" }),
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
      customInstance<AdminPlanImpact>({ url: `/admin/v1/plans/${id}/preview-impact`, method: "POST", data: { entitlements } }),
  });
}

export interface AdminPlanCreateInput {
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
    mutationFn: (data: AdminPlanCreateInput) => customInstance<AdminPlanRow>({ url: "/admin/v1/plans", method: "POST", data }),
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
    mutationFn: (data: AdminPlanUpdateInput) => customInstance<AdminPlanRow>({ url: `/admin/v1/plans/${id}`, method: "PATCH", data }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["admin-plans"] }),
  });
}

export function useAdminPlanDeactivate(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (reason: string) => customInstance<AdminPlanRow>({ url: `/admin/v1/plans/${id}/deactivate`, method: "POST", data: { reason } }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["admin-plans"] }),
  });
}
