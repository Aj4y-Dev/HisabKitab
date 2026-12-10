"use client";

import { useQuery, useQueryClient, type UseQueryResult } from "@tanstack/react-query";
import { customInstance } from "@/api/axios-instance";
import type { Product } from "@/api/generated/models/product";

/**
 * A product plus the mock's computed `hasHistory` flag — docs/backend-gaps.md
 * gap #16. Drives "Delete" vs. "Deactivate" in the Products UI: a product
 * with any stock transaction, invoice line, or purchase line against it can
 * never be deleted, only deactivated.
 */
export type ProductRow = Product & { hasHistory: boolean };

export interface ProductListParams {
  page?: number;
  limit?: number;
  search?: string;
  categoryId?: string;
  status?: string;
  stockState?: "in" | "low" | "out";
  lowStock?: string;
  sortField?: "name" | "stock" | "sellingPrice" | "updatedAt";
  sortDir?: "asc" | "desc";
}

export interface PagedResponse<T> {
  data: T[];
  meta: { page: number; limit: number; total: number };
}

/**
 * List query with search/filter/sort/pagination — the generated
 * `useProductControllerFindAll` is typed against the narrower
 * `ProductControllerFindAllParams` (no categoryId/stockState/sort), so this
 * calls the same real endpoint directly with the superset of params the
 * mock (src/mocks/handlers-business.ts) actually understands.
 */
export function useProductsList(
  businessId: string,
  params: ProductListParams,
): UseQueryResult<PagedResponse<ProductRow>> {
  return useQuery({
    queryKey: ["products", businessId, params],
    queryFn: () =>
      customInstance<PagedResponse<ProductRow>>({
        url: `/businesses/${businessId}/products`,
        method: "GET",
        params,
      }),
    enabled: !!businessId,
    placeholderData: (prev) => prev,
  });
}

export function useProduct(businessId: string, id: string) {
  return useQuery({
    queryKey: ["products", businessId, "one", id],
    queryFn: () =>
      customInstance<ProductRow>({ url: `/businesses/${businessId}/products/${id}`, method: "GET" }),
    enabled: !!businessId && !!id,
  });
}

/** Invalidates every products-list query for a business after a mutation. */
export function useInvalidateProducts(businessId: string) {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: ["products", businessId] });
}
