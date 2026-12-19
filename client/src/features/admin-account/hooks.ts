"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { customInstance } from "@/api/axios-instance";
import type { AdminSessionRow } from "@/api/admin-types";

export function useAdminMySessions() {
  return useQuery({
    queryKey: ["admin-account", "sessions"],
    queryFn: () => customInstance<AdminSessionRow[]>({ url: "/admin/v1/auth/sessions", method: "GET" }),
  });
}

export function useAdminRevokeSession() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (sessionId: string) => customInstance<{ message: string }>({ url: `/admin/v1/auth/sessions/${sessionId}`, method: "DELETE" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["admin-account", "sessions"] }),
  });
}

export function useAdminChangePassword() {
  return useMutation({
    mutationFn: (data: { currentPassword: string; newPassword: string }) =>
      customInstance<{ message: string }>({ url: "/admin/v1/auth/change-password", method: "POST", data }),
  });
}
