"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ADMIN_API_PREFIX, customInstance } from "@/api/axios-instance";
import type { AdminAdminDetail, AdminAdminRow, AdminRoleName, PaginatedResult } from "@/api/admin-types";

export interface AdminAdminsListParams {
  page: number;
  limit: number;
  q?: string;
  role?: string;
  status?: string;
}

function toSearchParams(params: AdminAdminsListParams): string {
  const sp = new URLSearchParams();
  sp.set("page", String(params.page));
  sp.set("limit", String(params.limit));
  if (params.q) sp.set("q", params.q);
  if (params.role) sp.set("role", params.role);
  if (params.status) sp.set("status", params.status);
  return sp.toString();
}

export function useAdminAdminsList(params: AdminAdminsListParams) {
  return useQuery({
    queryKey: ["admin-admins", params],
    queryFn: () => customInstance<PaginatedResult<AdminAdminRow>>({ url: `${ADMIN_API_PREFIX}/admins?${toSearchParams(params)}`, method: "GET" }),
    placeholderData: (prev) => prev,
  });
}

export function useAdminAdmin(id: string) {
  return useQuery({
    queryKey: ["admin-admins", "one", id],
    queryFn: () => customInstance<AdminAdminDetail>({ url: `${ADMIN_API_PREFIX}/admins/${id}`, method: "GET" }),
    enabled: !!id,
  });
}

export function useAdminAdminInvite() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: { email: string; role: AdminRoleName }) =>
      customInstance<AdminAdminDetail>({ url: `${ADMIN_API_PREFIX}/admins/invite`, method: "POST", data }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["admin-admins"] }),
  });
}

/** Row-level action from a list (unlike most other mutations, the id isn't known until click time, so it's a mutate variable rather than a bound hook argument). */
export function useAdminAdminResendInvite() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => customInstance<{ message: string }>({ url: `${ADMIN_API_PREFIX}/admins/${id}/resend-invite`, method: "POST" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["admin-admins"] }),
  });
}

export function useAdminAdminRevokeInvite() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      customInstance<{ message: string }>({ url: `${ADMIN_API_PREFIX}/admins/${id}/revoke-invite`, method: "POST", data: { reason } }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["admin-admins"] }),
  });
}

export function useAdminAdminChangeRole(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: { reason: string; roleName: AdminRoleName }) =>
      customInstance<AdminAdminDetail>({ url: `${ADMIN_API_PREFIX}/admins/${id}/role`, method: "PATCH", data }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["admin-admins"] }),
  });
}

export function useAdminAdminDeactivate(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (reason: string) => customInstance<AdminAdminDetail>({ url: `${ADMIN_API_PREFIX}/admins/${id}/deactivate`, method: "POST", data: { reason } }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["admin-admins"] }),
  });
}

export function useAdminAdminReactivate(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (reason: string) => customInstance<AdminAdminDetail>({ url: `${ADMIN_API_PREFIX}/admins/${id}/reactivate`, method: "POST", data: { reason } }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["admin-admins"] }),
  });
}

export function useAdminAdminResetMfa(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (reason: string) => customInstance<AdminAdminDetail>({ url: `${ADMIN_API_PREFIX}/admins/${id}/reset-mfa`, method: "POST", data: { reason } }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["admin-admins"] }),
  });
}
