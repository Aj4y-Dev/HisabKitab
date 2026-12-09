"use client";

import { useQuery } from "@tanstack/react-query";
import { customInstance } from "@/api/axios-instance";
import type { Plan } from "@/api/manual-types";

/**
 * GET /plans (client/docs/backend-gaps.md gap #1) — no orval hook exists
 * for it yet since the backend doesn't serve it, so this calls the
 * shared axios instance directly. Swap for a generated `useXyz` hook
 * with zero other changes once the real endpoint ships.
 */
export function usePlans() {
  return useQuery({
    queryKey: ["plans"],
    queryFn: () => customInstance<Plan[]>({ url: "/plans", method: "GET" }),
    staleTime: 5 * 60 * 1000,
  });
}
