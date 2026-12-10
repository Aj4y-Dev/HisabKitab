"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { customInstance } from "@/api/axios-instance";
import type { KhataEntry } from "@/api/generated/models/khataEntry";

export interface KhataListParams {
  page?: number;
  limit?: number;
  type?: KhataEntry["type"];
  from?: string;
  to?: string;
}

export interface KhataListResponse {
  data: KhataEntry[];
  meta: { page: number; limit: number; total: number };
  /** Present only when `from` is given — docs/backend-gaps.md gap #21 area. */
  openingBalance?: number;
}

export function useKhataLedger(businessId: string, customerId: string, params: KhataListParams) {
  return useQuery({
    queryKey: ["khata", businessId, customerId, params],
    queryFn: () =>
      customInstance<KhataListResponse>({
        url: `/businesses/${businessId}/customers/${customerId}/khata`,
        method: "GET",
        params,
      }),
    enabled: !!businessId && !!customerId,
    placeholderData: (prev) => prev,
  });
}

export function useInvalidateKhata(businessId: string, customerId: string) {
  const queryClient = useQueryClient();
  return () => {
    queryClient.invalidateQueries({ queryKey: ["khata", businessId, customerId] });
    queryClient.invalidateQueries({ queryKey: ["customers", businessId] });
    queryClient.invalidateQueries({ queryKey: ["invoices", businessId] });
  };
}

interface RecordEntryInput {
  amount: number;
  referenceId?: string;
  notes?: string;
}

interface RecordAdjustmentInput {
  amount: number;
  notes: string;
}

function useKhataMutation<T>(action: "credit-sale" | "payment" | "refund" | "adjustment") {
  return useMutation({
    mutationFn: ({ businessId, customerId, data }: { businessId: string; customerId: string; data: T }) =>
      customInstance<KhataEntry>({
        url: `/businesses/${businessId}/customers/${customerId}/khata/${action}`,
        method: "POST",
        data,
      }),
  });
}

export function useRecordCreditSale() {
  return useKhataMutation<RecordEntryInput>("credit-sale");
}
export function useRecordPayment() {
  return useKhataMutation<RecordEntryInput>("payment");
}
export function useRecordRefund() {
  return useKhataMutation<RecordEntryInput>("refund");
}
export function useRecordAdjustment() {
  return useKhataMutation<RecordAdjustmentInput>("adjustment");
}
