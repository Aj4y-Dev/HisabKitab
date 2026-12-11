"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { customInstance } from "@/api/axios-instance";
import type { Purchase } from "@/api/generated/models/purchase";

/** Purchase + the mock-only `purchaseNumber` field — docs/backend-gaps.md gap #4's note, carried forward. */
export type PurchaseRow = Purchase & { purchaseNumber: string };

export interface PurchaseListParams {
  page: number;
  limit: number;
  search?: string;
  status?: "ORDERED" | "RECEIVED" | "CANCELLED";
  paymentStatus?: "UNPAID" | "PARTIAL" | "PAID";
  supplierId?: string;
  from?: string;
  to?: string;
}

export interface PurchaseListResponse {
  data: PurchaseRow[];
  meta: { page: number; limit: number; total: number };
  summary: { totalPurchases: number; totalPaid: number; totalDue: number };
}

export function usePurchasesList(businessId: string, params: PurchaseListParams) {
  return useQuery({
    queryKey: ["purchases", businessId, params],
    queryFn: () =>
      customInstance<PurchaseListResponse>({ url: `/businesses/${businessId}/purchases`, method: "GET", params }),
    enabled: !!businessId,
  });
}

export function usePurchase(businessId: string, id: string) {
  return useQuery({
    queryKey: ["purchases", businessId, "one", id],
    queryFn: () => customInstance<PurchaseRow>({ url: `/businesses/${businessId}/purchases/${id}`, method: "GET" }),
    enabled: !!businessId && !!id,
  });
}

export function useInvalidatePurchases(businessId: string) {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: ["purchases", businessId] });
}

export interface PurchaseLineInput {
  productId: string;
  quantity: number;
  unitCost: number;
}

export interface CreatePurchaseInput {
  supplierId: string;
  purchaseDate: string;
  tax?: number;
  discount?: number;
  initialPaymentAmount?: number;
  items: PurchaseLineInput[];
  status: "ORDERED" | "RECEIVED";
}

export function useCreatePurchase(businessId: string) {
  return useMutation({
    mutationFn: (data: CreatePurchaseInput) =>
      customInstance<PurchaseRow>({ url: `/businesses/${businessId}/purchases`, method: "POST", data }),
  });
}

export function useUpdatePurchaseStatus(businessId: string) {
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: "RECEIVED" | "CANCELLED" }) =>
      customInstance<PurchaseRow>({
        url: `/businesses/${businessId}/purchases/${id}/status`,
        method: "PATCH",
        data: { status },
      }),
  });
}

export function useRecordPurchasePayment(businessId: string) {
  return useMutation({
    mutationFn: ({ id, amount }: { id: string; amount: number }) =>
      customInstance<PurchaseRow>({
        url: `/businesses/${businessId}/purchases/${id}/payments`,
        method: "POST",
        data: { amount },
      }),
  });
}
