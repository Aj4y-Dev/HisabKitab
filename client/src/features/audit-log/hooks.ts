"use client";

import { useQuery } from "@tanstack/react-query";
import { customInstance } from "@/api/axios-instance";
import type { PaginatedAuditLog } from "@/api/manual-types";

export interface AuditLogParams {
  page: number;
  limit: number;
  actorId?: string;
  action?: string;
  entityType?: string;
  from?: string;
  to?: string;
}

export function useAuditLog(businessId: string, params: AuditLogParams) {
  return useQuery({
    queryKey: ["audit-log", businessId, params],
    queryFn: () =>
      customInstance<PaginatedAuditLog>({ url: `/businesses/${businessId}/audit-logs`, method: "GET", params }),
    enabled: !!businessId,
  });
}
