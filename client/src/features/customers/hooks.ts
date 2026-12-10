"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { customInstance } from "@/api/axios-instance";
import type { Customer } from "@/api/generated/models/customer";

/** Customer + the mock's computed `lastActivityAt` — docs/backend-gaps.md gap #20. */
export type CustomerRow = Customer & { lastActivityAt: string | null };

export interface CustomerInput {
  name: string;
  phone?: string;
  email?: string;
  address?: string;
  pan?: string;
  notes?: string;
}

/** Plain array, not {data, meta} — docs/backend-gaps.md gap #12. */
export function useCustomersList(businessId: string) {
  return useQuery({
    queryKey: ["customers", businessId],
    queryFn: () => customInstance<CustomerRow[]>({ url: `/businesses/${businessId}/customers`, method: "GET" }),
    enabled: !!businessId,
  });
}

export function useCustomer(businessId: string, id: string) {
  return useQuery({
    queryKey: ["customers", businessId, "one", id],
    queryFn: () => customInstance<CustomerRow>({ url: `/businesses/${businessId}/customers/${id}`, method: "GET" }),
    enabled: !!businessId && !!id,
  });
}

export function useInvalidateCustomers(businessId: string) {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: ["customers", businessId] });
}

export function useCreateCustomer(businessId: string) {
  return useMutation({
    mutationFn: (data: CustomerInput) =>
      customInstance<CustomerRow>({ url: `/businesses/${businessId}/customers`, method: "POST", data }),
  });
}

export function useUpdateCustomer(businessId: string) {
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<CustomerInput> }) =>
      customInstance<CustomerRow>({ url: `/businesses/${businessId}/customers/${id}`, method: "PATCH", data }),
  });
}

export function useDeleteCustomer(businessId: string) {
  return useMutation({
    mutationFn: (id: string) =>
      customInstance<{ message: string }>({ url: `/businesses/${businessId}/customers/${id}`, method: "DELETE" }),
  });
}
