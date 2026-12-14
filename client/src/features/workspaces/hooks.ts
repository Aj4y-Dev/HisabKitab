"use client";

import { useMutation } from "@tanstack/react-query";
import { customInstance } from "@/api/axios-instance";
import type { WorkspaceType } from "@/lib/workspace-context";

/** docs/backend-gaps.md gap #39 — no real "leave workspace" endpoint for a non-owner member. */
export function useLeaveWorkspace(type: WorkspaceType, id: string) {
  return useMutation({
    mutationFn: () =>
      customInstance<{ message: string }>({
        url: `/${type === "business" ? "businesses" : "families"}/${id}/leave`,
        method: "POST",
      }),
  });
}
