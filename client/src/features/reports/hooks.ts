"use client";

import { useQuery } from "@tanstack/react-query";
import { customInstance } from "@/api/axios-instance";
import type { ReportsSummary } from "@/api/manual-types";

/** docs/backend-gaps.md gap #24 — no real endpoint exists for this at all. */
export function useReportsSummary(businessId: string, params: { from?: string; to?: string }) {
  return useQuery({
    queryKey: ["reports", businessId, params],
    queryFn: () => customInstance<ReportsSummary>({ url: `/businesses/${businessId}/reports`, method: "GET", params }),
    enabled: !!businessId,
  });
}
