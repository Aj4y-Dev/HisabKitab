"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { customInstance } from "@/api/axios-instance";
import type { Loan } from "@/api/generated/models/loan";
import type { FamilyExpense } from "@/api/generated/models/familyExpense";

export interface FamilyLoanInput {
  memberId?: string | null;
  type: string;
  lender?: string;
  principal: number;
  interestRate?: number | null;
  emiAmount?: number | null;
  dueDate?: string | null;
}

export interface LoanPayment {
  id: string;
  loanId: string;
  amount: number;
  date: string;
  method: FamilyExpense["paymentMethod"];
}

export type LoanWithPayments = Loan & { payments: LoanPayment[] };

export interface RecordLoanPaymentInput {
  amount: number;
  date?: string;
  method?: FamilyExpense["paymentMethod"];
  paidBy?: string;
}

export function useFamilyLoans(familyId: string) {
  return useQuery({
    queryKey: ["family-loans", familyId],
    queryFn: () => customInstance<Loan[]>({ url: `/families/${familyId}/loans`, method: "GET" }),
    enabled: !!familyId,
  });
}

export function useFamilyLoan(familyId: string, id: string) {
  return useQuery({
    queryKey: ["family-loans", familyId, "one", id],
    queryFn: () => customInstance<LoanWithPayments>({ url: `/families/${familyId}/loans/${id}`, method: "GET" }),
    enabled: !!familyId && !!id,
  });
}

export function useInvalidateFamilyLoans(familyId: string) {
  const queryClient = useQueryClient();
  return () => {
    queryClient.invalidateQueries({ queryKey: ["family-loans", familyId] });
    queryClient.invalidateQueries({ queryKey: ["family-expenses", familyId] });
  };
}

export function useCreateFamilyLoan(familyId: string) {
  return useMutation({
    mutationFn: (data: FamilyLoanInput) => customInstance<Loan>({ url: `/families/${familyId}/loans`, method: "POST", data }),
  });
}

export function useUpdateFamilyLoan(familyId: string) {
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<FamilyLoanInput> }) =>
      customInstance<Loan>({ url: `/families/${familyId}/loans/${id}`, method: "PATCH", data }),
  });
}

export function useRecordLoanPayment(familyId: string) {
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: RecordLoanPaymentInput }) =>
      customInstance<LoanWithPayments>({ url: `/families/${familyId}/loans/${id}/payments`, method: "POST", data }),
  });
}

export function useDeleteFamilyLoan(familyId: string) {
  return useMutation({
    mutationFn: (id: string) => customInstance<{ message: string }>({ url: `/families/${familyId}/loans/${id}`, method: "DELETE" }),
  });
}
