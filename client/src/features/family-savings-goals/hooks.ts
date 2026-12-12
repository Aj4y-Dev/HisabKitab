"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { customInstance } from "@/api/axios-instance";
import type { SavingsGoal } from "@/api/generated/models/savingsGoal";
import type { GoalContribution } from "@/api/generated/models/goalContribution";

export interface FamilySavingsGoalInput {
  name: string;
  type?: string;
  ownerId?: string | null;
  targetAmount: number;
  expectedDate?: string;
}

export interface GoalContributionInput {
  memberId: string;
  amount: number;
  date?: string;
}

export function useFamilySavingsGoals(familyId: string) {
  return useQuery({
    queryKey: ["family-savings-goals", familyId],
    queryFn: () => customInstance<SavingsGoal[]>({ url: `/families/${familyId}/savings-goals`, method: "GET" }),
    enabled: !!familyId,
  });
}

export function useFamilySavingsGoal(familyId: string, id: string) {
  return useQuery({
    queryKey: ["family-savings-goals", familyId, "one", id],
    queryFn: () => customInstance<SavingsGoal>({ url: `/families/${familyId}/savings-goals/${id}`, method: "GET" }),
    enabled: !!familyId && !!id,
  });
}

export function useInvalidateFamilySavingsGoals(familyId: string) {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: ["family-savings-goals", familyId] });
}

export function useCreateFamilySavingsGoal(familyId: string) {
  return useMutation({
    mutationFn: (data: FamilySavingsGoalInput) => customInstance<SavingsGoal>({ url: `/families/${familyId}/savings-goals`, method: "POST", data }),
  });
}

export function useUpdateFamilySavingsGoal(familyId: string) {
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<FamilySavingsGoalInput> }) =>
      customInstance<SavingsGoal>({ url: `/families/${familyId}/savings-goals/${id}`, method: "PATCH", data }),
  });
}

export function useUpdateFamilySavingsGoalStatus(familyId: string) {
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: SavingsGoal["status"] }) =>
      customInstance<SavingsGoal>({ url: `/families/${familyId}/savings-goals/${id}/status`, method: "PATCH", data: { status } }),
  });
}

export function useDeleteFamilySavingsGoal(familyId: string) {
  return useMutation({
    mutationFn: (id: string) => customInstance<{ message: string }>({ url: `/families/${familyId}/savings-goals/${id}`, method: "DELETE" }),
  });
}

export function useAddGoalContribution() {
  return useMutation({
    mutationFn: ({ goalId, data }: { goalId: string; data: GoalContributionInput }) =>
      customInstance<GoalContribution>({ url: `/goals/${goalId}/contributions`, method: "POST", data }),
  });
}

export function useRemoveGoalContribution() {
  return useMutation({
    mutationFn: ({ goalId, id }: { goalId: string; id: string }) =>
      customInstance<{ message: string }>({ url: `/goals/${goalId}/contributions/${id}`, method: "DELETE" }),
  });
}
