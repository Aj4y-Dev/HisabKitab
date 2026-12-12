"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { customInstance } from "@/api/axios-instance";
import type { FamilyExpense } from "@/api/generated/models/familyExpense";

export interface FamilyExpenseInput {
  memberId?: string | null;
  amount: number;
  category?: string;
  date: string;
  paymentMethod?: FamilyExpense["paymentMethod"];
  isShared?: boolean;
  sharedWith?: string[];
  notes?: string;
}

export interface BudgetWarning {
  budgetId: string;
  category: string;
  limitAmount: number;
  spent: number;
  overBy: number;
}

export type FamilyExpenseWithWarnings = FamilyExpense & { budgetWarnings?: BudgetWarning[] };

export function useFamilyExpenses(familyId: string, params?: { from?: string; to?: string }) {
  return useQuery({
    queryKey: ["family-expenses", familyId, params],
    queryFn: () => customInstance<FamilyExpense[]>({ url: `/families/${familyId}/expenses`, method: "GET", params }),
    enabled: !!familyId,
  });
}

export function useFamilyExpensesSummary(familyId: string, params?: { from?: string; to?: string }) {
  return useQuery({
    queryKey: ["family-expenses", familyId, "summary", params],
    queryFn: () => customInstance<{ byCategory: { category: string; total: number }[]; grandTotal: number }>({ url: `/families/${familyId}/expenses/summary`, method: "GET", params }),
    enabled: !!familyId,
  });
}

export function useInvalidateFamilyExpenses(familyId: string) {
  const queryClient = useQueryClient();
  return () => {
    queryClient.invalidateQueries({ queryKey: ["family-expenses", familyId] });
    queryClient.invalidateQueries({ queryKey: ["family-budgets", familyId] });
  };
}

export function useCreateFamilyExpense(familyId: string) {
  return useMutation({
    mutationFn: (data: FamilyExpenseInput) => customInstance<FamilyExpenseWithWarnings>({ url: `/families/${familyId}/expenses`, method: "POST", data }),
  });
}

export function useUpdateFamilyExpense(familyId: string) {
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<FamilyExpenseInput> }) =>
      customInstance<FamilyExpenseWithWarnings>({ url: `/families/${familyId}/expenses/${id}`, method: "PATCH", data }),
  });
}

export function useDeleteFamilyExpense(familyId: string) {
  return useMutation({
    mutationFn: (id: string) => customInstance<{ message: string }>({ url: `/families/${familyId}/expenses/${id}`, method: "DELETE" }),
  });
}
