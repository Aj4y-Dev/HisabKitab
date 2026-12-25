"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ADMIN_API_PREFIX, customInstance } from "@/api/axios-instance";
import type { AdminAccountDetail, AdminAccountRow, PaginatedResult } from "@/api/admin-types";

export interface AdminAccountsListParams {
  page: number;
  limit: number;
  q?: string;
  status?: string;
  planName?: string;
  sort?: string;
  sortDir?: "asc" | "desc";
}

function toSearchParams(params: AdminAccountsListParams): string {
  const sp = new URLSearchParams();
  sp.set("page", String(params.page));
  sp.set("limit", String(params.limit));
  if (params.q) sp.set("q", params.q);
  if (params.status) sp.set("status", params.status);
  if (params.planName) sp.set("planName", params.planName);
  if (params.sort) sp.set("sort", params.sort);
  if (params.sortDir) sp.set("sortDir", params.sortDir);
  return sp.toString();
}

export function useAdminAccountsList(params: AdminAccountsListParams) {
  return useQuery({
    queryKey: ["admin-accounts", params],
    queryFn: () => customInstance<PaginatedResult<AdminAccountRow>>({ url: `${ADMIN_API_PREFIX}/accounts?${toSearchParams(params)}`, method: "GET" }),
    placeholderData: (prev) => prev,
  });
}

export function useAdminAccount(id: string) {
  return useQuery({
    queryKey: ["admin-accounts", "one", id],
    queryFn: () => customInstance<AdminAccountDetail>({ url: `${ADMIN_API_PREFIX}/accounts/${id}`, method: "GET" }),
    enabled: !!id,
  });
}

function useAdminAccountAction(id: string, action: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (reason?: string) =>
      customInstance<AdminAccountDetail | { message: string }>({ url: `${ADMIN_API_PREFIX}/accounts/${id}/${action}`, method: "POST", data: reason ? { reason } : undefined }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-accounts"] });
    },
  });
}

export function useAdminAccountSuspend(id: string) {
  return useAdminAccountAction(id, "suspend");
}
export function useAdminAccountReactivate(id: string) {
  return useAdminAccountAction(id, "reactivate");
}
export function useAdminAccountForceLogout(id: string) {
  return useAdminAccountAction(id, "force-logout");
}
export function useAdminAccountSendPasswordReset(id: string) {
  return useAdminAccountAction(id, "send-password-reset");
}
export function useAdminAccountResendVerification(id: string) {
  return useAdminAccountAction(id, "resend-verification");
}
export function useAdminAccountDelete(id: string) {
  return useAdminAccountAction(id, "soft-delete");
}
export function useAdminAccountRestore(id: string) {
  return useAdminAccountAction(id, "restore");
}
