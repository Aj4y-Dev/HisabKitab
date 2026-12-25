"use client";

import { useQuery } from "@tanstack/react-query";
import { ADMIN_API_PREFIX, customInstance } from "@/api/axios-instance";
import type { AdminDashboardStats, AdminSystemHealth } from "@/api/admin-types";

export function useAdminDashboardStats() {
  return useQuery({
    queryKey: ["admin-dashboard-stats"],
    queryFn: () => customInstance<AdminDashboardStats>({ url: `${ADMIN_API_PREFIX}/dashboard/stats`, method: "GET" }),
  });
}

export function useAdminSystemHealth() {
  return useQuery({
    queryKey: ["admin-system-health"],
    queryFn: () => customInstance<AdminSystemHealth>({ url: `${ADMIN_API_PREFIX}/system/health`, method: "GET" }),
  });
}
