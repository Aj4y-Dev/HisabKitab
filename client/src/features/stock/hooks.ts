"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { customInstance } from "@/api/axios-instance";
import type { PagedResponse } from "@/features/products/hooks";

export interface StockTransaction {
  id: string;
  businessId: string;
  productId: string;
  productName: string;
  type: "STOCK_IN" | "STOCK_OUT" | "SALE" | "RETURN" | "ADJUSTMENT";
  quantity: number;
  prevStock: number;
  newStock: number;
  reason: string;
  reference: string | null;
  performedBy: string;
  createdAt: string;
}

export interface StockTransactionListParams {
  page?: number;
  limit?: number;
  productId?: string;
  type?: StockTransaction["type"];
  performedBy?: string;
  from?: string;
  to?: string;
}

/** Flat stock log — docs/backend-gaps.md gap #5. */
export function useStockTransactionsList(businessId: string, params: StockTransactionListParams) {
  return useQuery({
    queryKey: ["stock-transactions", businessId, params],
    queryFn: () =>
      customInstance<PagedResponse<StockTransaction>>({
        url: `/businesses/${businessId}/stock-transactions`,
        method: "GET",
        params,
      }),
    enabled: !!businessId,
    placeholderData: (prev) => prev,
  });
}

/** Per-product stock history — same shape, scoped to one product. */
export function useProductStockHistory(
  businessId: string,
  productId: string,
  params: Omit<StockTransactionListParams, "productId"> = {},
) {
  return useQuery({
    queryKey: ["stock-transactions", businessId, "product", productId, params],
    queryFn: () =>
      customInstance<PagedResponse<StockTransaction>>({
        url: `/businesses/${businessId}/products/${productId}/stock-transactions`,
        method: "GET",
        params,
      }),
    enabled: !!businessId && !!productId,
    placeholderData: (prev) => prev,
  });
}

function useStockMutation(action: "stock-in" | "stock-out" | "adjustment") {
  return useMutation({
    mutationFn: ({
      businessId,
      productId,
      data,
    }: {
      businessId: string;
      productId: string;
      data: { quantity: number; reason?: string };
    }) =>
      customInstance<StockTransaction>({
        url: `/businesses/${businessId}/products/${productId}/stock-transactions/${action}`,
        method: "POST",
        data,
      }),
  });
}

export function useStockIn() {
  return useStockMutation("stock-in");
}
export function useStockOut() {
  return useStockMutation("stock-out");
}
export function useStockAdjustment() {
  return useStockMutation("adjustment");
}

export function useInvalidateStock(businessId: string) {
  const queryClient = useQueryClient();
  return () => {
    queryClient.invalidateQueries({ queryKey: ["stock-transactions", businessId] });
    queryClient.invalidateQueries({ queryKey: ["products", businessId] });
  };
}
