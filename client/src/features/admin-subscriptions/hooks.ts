"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ADMIN_API_PREFIX, customInstance } from "@/api/axios-instance";
import type { AdminSubscriptionRow, AdminSubscriptionDetail, PaginatedResult } from "@/api/admin-types";

export interface AdminSubscriptionsListParams {
  page: number;
  limit: number;
  planName?: string;
  status?: string;
  expiringWithinDays?: number;
}

function toSearchParams(params: AdminSubscriptionsListParams): string {
  const sp = new URLSearchParams();
  sp.set("page", String(params.page));
  sp.set("limit", String(params.limit));
  if (params.planName) sp.set("planName", params.planName);
  if (params.status) sp.set("status", params.status);
  if (params.expiringWithinDays) sp.set("expiringWithinDays", String(params.expiringWithinDays));
  return sp.toString();
}

export function useAdminSubscriptionsList(params: AdminSubscriptionsListParams) {
  return useQuery({
    queryKey: ["admin-subscriptions", params],
    queryFn: () => customInstance<PaginatedResult<AdminSubscriptionRow>>({ url: `${ADMIN_API_PREFIX}/subscriptions?${toSearchParams(params)}`, method: "GET" }),
    placeholderData: (prev) => prev,
  });
}

export function useAdminSubscription(id: string) {
  return useQuery({
    queryKey: ["admin-subscriptions", "one", id],
    queryFn: () => customInstance<AdminSubscriptionDetail>({ url: `${ADMIN_API_PREFIX}/subscriptions/${id}`, method: "GET" }),
    enabled: !!id,
  });
}

function useSubscriptionAction<TBody extends Record<string, unknown>>(id: string, action: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: TBody) => customInstance<AdminSubscriptionDetail>({ url: `${ADMIN_API_PREFIX}/subscriptions/${id}/${action}`, method: "POST", data: body }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-subscriptions"] });
      queryClient.invalidateQueries({ queryKey: ["admin-accounts"] });
    },
  });
}

export function useAdminSubscriptionOverride(id: string) {
  return useSubscriptionAction<{ reason: string; planName: string; expiresAt: string }>(id, "override");
}
export function useAdminSubscriptionExtendTrial(id: string) {
  return useSubscriptionAction<{ reason: string; days: number }>(id, "extend-trial");
}
export function useAdminSubscriptionCancel(id: string) {
  return useSubscriptionAction<{ reason: string }>(id, "cancel");
}
