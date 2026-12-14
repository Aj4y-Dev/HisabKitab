"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { customInstance } from "@/api/axios-instance";
import type { InviteDetails } from "@/api/manual-types";

/** Real endpoint for staff invites (docs/backend-gaps.md gap #2); generalized to family invites too (gap #34). */
export function useInvite(token: string) {
  return useQuery({
    queryKey: ["invite", token],
    queryFn: () => customInstance<InviteDetails>({ url: `/invite/${token}`, method: "GET" }),
    enabled: !!token,
    retry: false,
  });
}

export function useAcceptInvite(token: string) {
  return useMutation({
    mutationFn: () => customInstance<{ message: string; type: string; workspaceId: string; workspaceName: string }>({
      url: `/invite/${token}/accept`,
      method: "POST",
    }),
  });
}

/** gap #34 — decline has no documented real endpoint (the original staff-invite gap only specifies accept). */
export function useDeclineInvite(token: string) {
  return useMutation({
    mutationFn: () => customInstance<{ message: string }>({ url: `/invite/${token}/decline`, method: "POST" }),
  });
}
