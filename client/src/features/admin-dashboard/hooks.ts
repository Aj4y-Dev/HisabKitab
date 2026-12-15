"use client";

import { useQuery } from "@tanstack/react-query";
import { customInstance } from "@/api/axios-instance";
import type { AdminDashboardStats, AdminSystemHealth } from "@/api/admin-types";

export function useAdminDashboardStats() {
  return useQuery({
    queryKey: ["admin-dashboard-stats"],
    queryFn: () => customInstance<AdminDashboardStats>({ url: "/admin/v1/dashboard/stats", method: "GET" }),
  });
}

export function useAdminSystemHealth() {
  return useQuery({
    queryKey: ["admin-system-health"],
    queryFn: () => customInstance<AdminSystemHealth>({ url: "/admin/v1/system/health", method: "GET" }),
  });
}
