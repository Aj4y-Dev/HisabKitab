"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { customInstance } from "@/api/axios-instance";
import type { Category } from "@/api/generated/models/category";

export function useCategoriesList(businessId: string, search = "") {
  return useQuery({
    queryKey: ["categories", businessId, search],
    queryFn: () =>
      customInstance<{ data: Category[]; meta: { page: number; limit: number; total: number } }>({
        url: `/businesses/${businessId}/categories`,
        method: "GET",
        params: search ? { search } : undefined,
      }),
    enabled: !!businessId,
  });
}

export function useInvalidateCategories(businessId: string) {
  const queryClient = useQueryClient();
  return () => {
    queryClient.invalidateQueries({ queryKey: ["categories", businessId] });
    queryClient.invalidateQueries({ queryKey: ["products", businessId] });
  };
}

export function useCreateCategory(businessId: string) {
  return useMutation({
    mutationFn: (data: { name: string; parentId?: string | null }) =>
      customInstance<Category>({ url: `/businesses/${businessId}/categories`, method: "POST", data }),
  });
}

export function useUpdateCategory(businessId: string) {
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: { name?: string; parentId?: string | null } }) =>
      customInstance<Category>({
        url: `/businesses/${businessId}/categories/${id}`,
        method: "PATCH",
        data,
      }),
  });
}

export function useDeleteCategory(businessId: string) {
  return useMutation({
    mutationFn: (id: string) =>
      customInstance<{ message: string }>({
        url: `/businesses/${businessId}/categories/${id}`,
        method: "DELETE",
      }),
  });
}

export function useUpdateProductCategory(businessId: string) {
  return useMutation({
    mutationFn: ({ productId, categoryId }: { productId: string; categoryId: string | null }) =>
      customInstance({
        url: `/businesses/${businessId}/products/${productId}`,
        method: "PATCH",
        data: { categoryId },
      }),
  });
}
