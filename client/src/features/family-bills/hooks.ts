"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { customInstance } from "@/api/axios-instance";
import type { Bill } from "@/api/generated/models/bill";
import type { FamilyExpense } from "@/api/generated/models/familyExpense";

export interface FamilyBillInput {
  name: string;
  amount: number;
  frequency: Bill["frequency"];
  dueDate: string;
}

export interface MarkBillPaidInput {
  paidBy: string;
  amount?: number;
  date?: string;
  method?: FamilyExpense["paymentMethod"];
}

export function useFamilyBills(familyId: string) {
  return useQuery({
    queryKey: ["family-bills", familyId],
    queryFn: () => customInstance<Bill[]>({ url: `/families/${familyId}/bills`, method: "GET" }),
    enabled: !!familyId,
  });
}

export function useFamilyBill(familyId: string, id: string) {
  return useQuery({
    queryKey: ["family-bills", familyId, "one", id],
    queryFn: () => customInstance<Bill>({ url: `/families/${familyId}/bills/${id}`, method: "GET" }),
    enabled: !!familyId && !!id,
  });
}

export function useInvalidateFamilyBills(familyId: string) {
  const queryClient = useQueryClient();
  return () => {
    queryClient.invalidateQueries({ queryKey: ["family-bills", familyId] });
    queryClient.invalidateQueries({ queryKey: ["family-expenses", familyId] });
    queryClient.invalidateQueries({ queryKey: ["family-budgets", familyId] });
  };
}

export function useCreateFamilyBill(familyId: string) {
  return useMutation({
    mutationFn: (data: FamilyBillInput) => customInstance<Bill>({ url: `/families/${familyId}/bills`, method: "POST", data }),
  });
}

export function useUpdateFamilyBill(familyId: string) {
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<FamilyBillInput> }) =>
      customInstance<Bill>({ url: `/families/${familyId}/bills/${id}`, method: "PATCH", data }),
  });
}

export function useMarkFamilyBillPaid(familyId: string) {
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: MarkBillPaidInput }) =>
      customInstance<Bill>({ url: `/families/${familyId}/bills/${id}/mark-paid`, method: "POST", data }),
  });
}

export function useDeleteFamilyBill(familyId: string) {
  return useMutation({
    mutationFn: (id: string) => customInstance<{ message: string }>({ url: `/families/${familyId}/bills/${id}`, method: "DELETE" }),
  });
}
