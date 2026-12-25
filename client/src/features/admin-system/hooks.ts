"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ADMIN_API_PREFIX, customInstance } from "@/api/axios-instance";
import type { AdminJobRow, AdminJobRunRow, PaginatedResult } from "@/api/admin-types";

export function useAdminJobsList() {
  return useQuery({
    queryKey: ["admin-system", "jobs"],
    queryFn: () => customInstance<AdminJobRow[]>({ url: `${ADMIN_API_PREFIX}/system/jobs`, method: "GET" }),
  });
}

export function useAdminJobRuns(jobName: string, page: number, limit = 10) {
  return useQuery({
    queryKey: ["admin-system", "job-runs", jobName, page, limit],
    queryFn: () => customInstance<PaginatedResult<AdminJobRunRow>>({ url: `${ADMIN_API_PREFIX}/system/jobs/${jobName}/runs?page=${page}&limit=${limit}`, method: "GET" }),
    enabled: !!jobName,
    placeholderData: (prev) => prev,
  });
}

export function useAdminRunJob(jobName: string) {
  const queryClient = useQueryClient();
  return useMutation({
    // Server RunJobDto accepts `{ dryRun?: boolean }` only (forbidNonWhitelisted).
    mutationFn: (data: { reason?: string; dryRun?: boolean }) =>
      customInstance<AdminJobRunRow>({
        url: `${ADMIN_API_PREFIX}/system/jobs/${jobName}/run`,
        method: "POST",
        data: data.dryRun !== undefined ? { dryRun: data.dryRun } : {},
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-system"] });
    },
  });
}
