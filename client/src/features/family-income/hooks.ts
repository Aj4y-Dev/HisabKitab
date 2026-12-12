"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { customInstance } from "@/api/axios-instance";
import type { FamilyIncome } from "@/api/generated/models/familyIncome";

export type RedactedFamilyIncome = Omit<FamilyIncome, "amount"> & { amount: number | null; amountHidden: boolean };

export interface FamilyIncomeInput {
  memberId: string;
  source?: string;
  amount: number;
  date: string;
  category?: string;
  notes?: string;
}

export interface FamilyIncomeSummary {
  total: number;
  byMember: Array<{ memberId: string; memberName: string; total: number | null; hidden: boolean }>;
}

export function useFamilyIncomes(familyId: string, params?: { from?: string; to?: string }) {
  return useQuery({
    queryKey: ["family-income", familyId, params],
    queryFn: () => customInstance<RedactedFamilyIncome[]>({ url: `/families/${familyId}/incomes`, method: "GET", params }),
    enabled: !!familyId,
  });
}

export function useFamilyIncomeSummary(familyId: string, params?: { from?: string; to?: string }) {
  return useQuery({
    queryKey: ["family-income", familyId, "summary", params],
    queryFn: () => customInstance<FamilyIncomeSummary>({ url: `/families/${familyId}/incomes/summary`, method: "GET", params }),
    enabled: !!familyId,
  });
}

export function useInvalidateFamilyIncome(familyId: string) {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: ["family-income", familyId] });
}

export function useCreateFamilyIncome(familyId: string) {
  return useMutation({
    mutationFn: (data: FamilyIncomeInput) => customInstance<FamilyIncome>({ url: `/families/${familyId}/incomes`, method: "POST", data }),
  });
}

export function useUpdateFamilyIncome(familyId: string) {
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<FamilyIncomeInput> }) =>
      customInstance<FamilyIncome>({ url: `/families/${familyId}/incomes/${id}`, method: "PATCH", data }),
  });
}

export function useDeleteFamilyIncome(familyId: string) {
  return useMutation({
    mutationFn: (id: string) => customInstance<{ message: string }>({ url: `/families/${familyId}/incomes/${id}`, method: "DELETE" }),
  });
}

/** docs/backend-gaps.md gap (new) — "Add every month" recurring reminder has no real endpoint yet. */
export function useSetFamilyIncomeRecurringReminder(familyId: string) {
  return useMutation({
    mutationFn: (id: string) => customInstance<{ message: string }>({ url: `/families/${familyId}/incomes/${id}/recurring-reminder`, method: "POST" }),
  });
}
