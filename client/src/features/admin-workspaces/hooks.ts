"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ADMIN_API_PREFIX, customInstance } from "@/api/axios-instance";
import type { AdminBusinessRow, AdminBusinessDetail, AdminFamilyRow, AdminFamilyDetail, PaginatedResult } from "@/api/admin-types";

export interface AdminWorkspacesListParams {
  page: number;
  limit: number;
  status?: string;
  planName?: string;
  owner?: string;
}

function toSearchParams(params: AdminWorkspacesListParams): string {
  const sp = new URLSearchParams();
  sp.set("page", String(params.page));
  sp.set("limit", String(params.limit));
  if (params.status) sp.set("status", params.status);
  if (params.planName) sp.set("planName", params.planName);
  if (params.owner) sp.set("owner", params.owner);
  return sp.toString();
}

export function useAdminBusinessesList(params: AdminWorkspacesListParams) {
  return useQuery({
    queryKey: ["admin-workspaces-businesses", params],
    queryFn: () => customInstance<PaginatedResult<AdminBusinessRow>>({ url: `${ADMIN_API_PREFIX}/workspaces/businesses?${toSearchParams(params)}`, method: "GET" }),
    placeholderData: (prev) => prev,
  });
}

export function useAdminFamiliesList(params: AdminWorkspacesListParams) {
  return useQuery({
    queryKey: ["admin-workspaces-families", params],
    queryFn: () => customInstance<PaginatedResult<AdminFamilyRow>>({ url: `${ADMIN_API_PREFIX}/workspaces/families?${toSearchParams(params)}`, method: "GET" }),
    placeholderData: (prev) => prev,
  });
}

export function useAdminBusiness(id: string) {
  return useQuery({
    queryKey: ["admin-workspaces-businesses", "one", id],
    queryFn: () => customInstance<AdminBusinessDetail>({ url: `${ADMIN_API_PREFIX}/workspaces/businesses/${id}`, method: "GET" }),
    enabled: !!id,
  });
}

export function useAdminFamily(id: string) {
  return useQuery({
    queryKey: ["admin-workspaces-families", "one", id],
    queryFn: () => customInstance<AdminFamilyDetail>({ url: `${ADMIN_API_PREFIX}/workspaces/families/${id}`, method: "GET" }),
    enabled: !!id,
  });
}

function useWorkspaceAction(kind: "businesses" | "families", id: string, action: "suspend" | "reactivate") {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (reason: string) =>
      customInstance<AdminBusinessDetail | AdminFamilyDetail>({ url: `${ADMIN_API_PREFIX}/workspaces/${kind}/${id}/${action}`, method: "POST", data: { reason } }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`admin-workspaces-${kind}`] });
    },
  });
}

export function useAdminBusinessSuspend(id: string) {
  return useWorkspaceAction("businesses", id, "suspend");
}
export function useAdminBusinessReactivate(id: string) {
  return useWorkspaceAction("businesses", id, "reactivate");
}
export function useAdminFamilySuspend(id: string) {
  return useWorkspaceAction("families", id, "suspend");
}
export function useAdminFamilyReactivate(id: string) {
  return useWorkspaceAction("families", id, "reactivate");
}
