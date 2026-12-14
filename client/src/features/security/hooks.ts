"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { customInstance } from "@/api/axios-instance";
import type { AccountSessionRow, PaginatedSecurityEvents } from "@/api/manual-types";

/** `GET /auth/sessions` is real but not in the generated client (docs/backend-gaps.md gap #36). */
export function useSessions() {
  return useQuery({
    queryKey: ["auth-sessions"],
    queryFn: () => customInstance<AccountSessionRow[]>({ url: `/auth/sessions`, method: "GET" }),
  });
}

export function useInvalidateSessions() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: ["auth-sessions"] });
}

/** `DELETE /auth/sessions/:id` is real but not in the generated client. */
export function useRevokeSession() {
  return useMutation({
    mutationFn: (id: string) => customInstance<{ message: string }>({ url: `/auth/sessions/${id}`, method: "DELETE" }),
  });
}

/** gap #37 — no real account-level activity-log endpoint exists yet. */
export function useSecurityEvents(page: number, limit: number, action?: string) {
  return useQuery({
    queryKey: ["security-events", page, limit, action],
    queryFn: () =>
      customInstance<PaginatedSecurityEvents>({
        url: `/auth/security-events`,
        method: "GET",
        params: { page, limit, ...(action ? { action } : {}) },
      }),
  });
}

/** gap #38 — no real tenant self-delete endpoint exists yet. */
export function useDeleteAccount() {
  return useMutation({
    mutationFn: (data: { email: string; password: string }) =>
      customInstance<{ message: string }>({ url: `/auth/delete-account`, method: "POST", data }),
  });
}
