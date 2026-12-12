"use client";

import { useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { customInstance } from "@/api/axios-instance";
import type { Budget } from "@/api/generated/models/budget";

export interface FamilyBudgetInput {
  memberId?: string | null;
  category?: string;
  limitAmount: number;
  period: Budget["period"];
  startDate: string;
  endDate?: string | null;
}

export interface BudgetProgress {
  limitAmount: number;
  spent: number;
  remaining: number;
  percent: number;
  periodStart: string;
  periodEnd: string;
  daysLeft: number;
  timeElapsedPercent: number;
  pace: "on_pace" | "over_pace";
}

export function useFamilyBudgets(familyId: string) {
  return useQuery({
    queryKey: ["family-budgets", familyId],
    queryFn: () => customInstance<Budget[]>({ url: `/families/${familyId}/budgets`, method: "GET" }),
    enabled: !!familyId,
  });
}

export function useFamilyBudgetProgress(familyId: string, id: string) {
  return useQuery({
    queryKey: ["family-budgets", familyId, "progress", id],
    queryFn: () => customInstance<BudgetProgress>({ url: `/families/${familyId}/budgets/${id}/progress`, method: "GET" }),
    enabled: !!familyId && !!id,
  });
}

/** Fans out one progress fetch per budget (small N — a household rarely has more than a handful) so the Budgets page can show every card's bar without a bespoke batch endpoint. */
export function useFamilyBudgetsProgress(familyId: string, budgetIds: string[]) {
  return useQueries({
    queries: budgetIds.map((id) => ({
      queryKey: ["family-budgets", familyId, "progress", id],
      queryFn: () => customInstance<BudgetProgress>({ url: `/families/${familyId}/budgets/${id}/progress`, method: "GET" }),
      enabled: !!familyId && !!id,
    })),
  });
}

export function useInvalidateFamilyBudgets(familyId: string) {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: ["family-budgets", familyId] });
}

export function useCreateFamilyBudget(familyId: string) {
  return useMutation({
    mutationFn: (data: FamilyBudgetInput) => customInstance<Budget>({ url: `/families/${familyId}/budgets`, method: "POST", data }),
  });
}

export function useUpdateFamilyBudget(familyId: string) {
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<FamilyBudgetInput> }) =>
      customInstance<Budget>({ url: `/families/${familyId}/budgets/${id}`, method: "PATCH", data }),
  });
}

export function useDeleteFamilyBudget(familyId: string) {
  return useMutation({
    mutationFn: (id: string) => customInstance<{ message: string }>({ url: `/families/${familyId}/budgets/${id}`, method: "DELETE" }),
  });
}

export function useCopyLastMonthBudgets(familyId: string) {
  return useMutation({
    mutationFn: () => customInstance<Budget[]>({ url: `/families/${familyId}/budgets/copy-last-month`, method: "POST" }),
  });
}
