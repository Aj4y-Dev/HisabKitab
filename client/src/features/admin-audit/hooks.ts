"use client";

import { useQuery } from "@tanstack/react-query";
import { ADMIN_API_PREFIX, customInstance } from "@/api/axios-instance";
import type { AdminAuditLogRow, AdminAuditLogDetail, PaginatedResult } from "@/api/admin-types";

export interface AdminAuditListParams {
  page: number;
  limit: number;
  targetType?: string;
  targetId?: string;
  adminId?: string;
  action?: string;
  outcome?: string;
  from?: string;
  to?: string;
}

function toSearchParams(params: AdminAuditListParams): string {
  const sp = new URLSearchParams();
  sp.set("page", String(params.page));
  sp.set("limit", String(params.limit));
  if (params.targetType) sp.set("targetType", params.targetType);
  if (params.targetId) sp.set("targetId", params.targetId);
  if (params.adminId) sp.set("adminId", params.adminId);
  if (params.action) sp.set("action", params.action);
  if (params.outcome) sp.set("outcome", params.outcome);
  if (params.from) sp.set("from", params.from);
  if (params.to) sp.set("to", params.to);
  return sp.toString();
}

export function useAdminAuditList(params: AdminAuditListParams) {
  return useQuery({
    queryKey: ["admin-audit", params],
    queryFn: () => customInstance<PaginatedResult<AdminAuditLogRow>>({ url: `${ADMIN_API_PREFIX}/audit?${toSearchParams(params)}`, method: "GET" }),
    placeholderData: (prev) => prev,
  });
}

export function useAdminAuditDetail(id: string) {
  return useQuery({
    queryKey: ["admin-audit", "one", id],
    queryFn: () => customInstance<AdminAuditLogDetail>({ url: `${ADMIN_API_PREFIX}/audit/${id}`, method: "GET" }),
    enabled: !!id,
  });
}
