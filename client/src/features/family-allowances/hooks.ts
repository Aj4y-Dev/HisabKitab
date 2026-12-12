"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { customInstance } from "@/api/axios-instance";
import type { Allowance } from "@/api/generated/models/allowance";

export interface FamilyAllowanceInput {
  childId: string;
  parentId: string;
  amount: number;
  period: Allowance["period"];
  spendingLimit?: number | null;
  startDate: string;
}

export function useFamilyAllowances(familyId: string) {
  return useQuery({
    queryKey: ["family-allowances", familyId],
    queryFn: () => customInstance<Allowance[]>({ url: `/families/${familyId}/allowances`, method: "GET" }),
    enabled: !!familyId,
  });
}

export function useInvalidateFamilyAllowances(familyId: string) {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: ["family-allowances", familyId] });
}

export function useCreateFamilyAllowance(familyId: string) {
  return useMutation({
    mutationFn: (data: FamilyAllowanceInput) => customInstance<Allowance>({ url: `/families/${familyId}/allowances`, method: "POST", data }),
  });
}

export function useUpdateFamilyAllowance(familyId: string) {
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<FamilyAllowanceInput> }) =>
      customInstance<Allowance>({ url: `/families/${familyId}/allowances/${id}`, method: "PATCH", data }),
  });
}

export function useDeleteFamilyAllowance(familyId: string) {
  return useMutation({
    mutationFn: (id: string) => customInstance<{ message: string }>({ url: `/families/${familyId}/allowances/${id}`, method: "DELETE" }),
  });
}
