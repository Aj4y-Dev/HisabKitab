"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ADMIN_API_PREFIX, customInstance } from "@/api/axios-instance";
import type { AdminPaymentDetail, AdminPaymentsListResult } from "@/api/admin-types";

export interface AdminPaymentsListParams {
  page: number;
  limit: number;
  gateway?: string;
  status?: string;
  from?: string;
  to?: string;
  minAmount?: number;
  maxAmount?: number;
  q?: string;
}

function toSearchParams(params: AdminPaymentsListParams): string {
  const sp = new URLSearchParams();
  sp.set("page", String(params.page));
  sp.set("limit", String(params.limit));
  if (params.gateway) sp.set("gateway", params.gateway);
  if (params.status) sp.set("status", params.status);
  if (params.from) sp.set("from", params.from);
  if (params.to) sp.set("to", params.to);
  if (params.minAmount !== undefined) sp.set("minAmount", String(params.minAmount));
  if (params.maxAmount !== undefined) sp.set("maxAmount", String(params.maxAmount));
  if (params.q) sp.set("q", params.q);
  return sp.toString();
}

export function useAdminPaymentsList(params: AdminPaymentsListParams) {
  return useQuery({
    queryKey: ["admin-payments", params],
    queryFn: () => customInstance<AdminPaymentsListResult>({ url: `${ADMIN_API_PREFIX}/payments?${toSearchParams(params)}`, method: "GET" }),
    placeholderData: (prev) => prev,
  });
}

export function useAdminPayment(id: string) {
  return useQuery({
    queryKey: ["admin-payments", "one", id],
    queryFn: () => customInstance<AdminPaymentDetail>({ url: `${ADMIN_API_PREFIX}/payments/${id}`, method: "GET" }),
    enabled: !!id,
  });
}

export function useAdminPaymentCheckStatus(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => customInstance<AdminPaymentDetail>({ url: `${ADMIN_API_PREFIX}/payments/${id}/check-status`, method: "POST" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["admin-payments"] }),
  });
}

export function useAdminPaymentMarkRefunded(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: { reason: string; keepAccess: boolean }) =>
      customInstance<AdminPaymentDetail>({ url: `${ADMIN_API_PREFIX}/payments/${id}/mark-refunded`, method: "POST", data }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["admin-payments"] }),
  });
}
