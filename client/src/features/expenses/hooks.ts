"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { customInstance } from "@/api/axios-instance";
import type { Expense } from "@/api/generated/models/expense";

export interface ExpenseInput {
  category: string;
  amount: number;
  date: string;
  description?: string;
  attachmentUrl?: string;
}

/** Plain array (from=/to= only), not paginated — matches the real generated `expenses.ts` client. */
export function useExpensesList(businessId: string, params: { from?: string; to?: string }) {
  return useQuery({
    queryKey: ["expenses", businessId, params],
    queryFn: () => customInstance<Expense[]>({ url: `/businesses/${businessId}/expenses`, method: "GET", params }),
    enabled: !!businessId,
  });
}

export interface ExpenseCategorySummary {
  byCategory: { category: string; total: number }[];
  grandTotal: number;
}

export function useExpensesSummary(businessId: string, params: { from?: string; to?: string }) {
  return useQuery({
    queryKey: ["expenses", businessId, "summary", params],
    queryFn: () =>
      customInstance<ExpenseCategorySummary>({ url: `/businesses/${businessId}/expenses/summary`, method: "GET", params }),
    enabled: !!businessId,
  });
}

export function useInvalidateExpenses(businessId: string) {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: ["expenses", businessId] });
}

export function useCreateExpense(businessId: string) {
  return useMutation({
    mutationFn: (data: ExpenseInput) =>
      customInstance<Expense>({ url: `/businesses/${businessId}/expenses`, method: "POST", data }),
  });
}

export function useUpdateExpense(businessId: string) {
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<ExpenseInput> }) =>
      customInstance<Expense>({ url: `/businesses/${businessId}/expenses/${id}`, method: "PATCH", data }),
  });
}

export function useDeleteExpense(businessId: string) {
  return useMutation({
    mutationFn: (id: string) =>
      customInstance<{ message: string }>({ url: `/businesses/${businessId}/expenses/${id}`, method: "DELETE" }),
  });
}
