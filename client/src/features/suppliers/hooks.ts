"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { customInstance } from "@/api/axios-instance";
import type { Supplier } from "@/api/generated/models/supplier";
import type { SupplierLedgerEntry, PaginatedSupplierLedger } from "@/api/manual-types";

export interface SupplierInput {
  name: string;
  company?: string;
  phone?: string;
  email?: string;
  address?: string;
  pan?: string;
  status?: "ACTIVE" | "INACTIVE";
}

export interface SupplierListParams {
  page: number;
  limit: number;
  search?: string;
  status?: "ACTIVE" | "INACTIVE";
  hasPayable?: boolean;
  sortField?: "name" | "outstanding";
  sortDir?: "asc" | "desc";
}

export interface SupplierListResponse {
  data: Supplier[];
  meta: { page: number; limit: number; total: number };
}

export function useSuppliersList(businessId: string, params: SupplierListParams) {
  return useQuery({
    queryKey: ["suppliers", businessId, params],
    queryFn: () =>
      customInstance<SupplierListResponse>({
        url: `/businesses/${businessId}/suppliers`,
        method: "GET",
        params,
      }),
    enabled: !!businessId,
  });
}

export function useSupplier(businessId: string, id: string) {
  return useQuery({
    queryKey: ["suppliers", businessId, "one", id],
    queryFn: () => customInstance<Supplier>({ url: `/businesses/${businessId}/suppliers/${id}`, method: "GET" }),
    enabled: !!businessId && !!id,
  });
}

export function useInvalidateSuppliers(businessId: string) {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: ["suppliers", businessId] });
}

export function useCreateSupplier(businessId: string) {
  return useMutation({
    mutationFn: (data: SupplierInput) =>
      customInstance<Supplier>({ url: `/businesses/${businessId}/suppliers`, method: "POST", data }),
  });
}

export function useUpdateSupplier(businessId: string) {
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<SupplierInput> }) =>
      customInstance<Supplier>({ url: `/businesses/${businessId}/suppliers/${id}`, method: "PATCH", data }),
  });
}

export function useRecordSupplierAdjustment(businessId: string) {
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: { amount: number; reason: string } }) =>
      customInstance<{ message: string }>({
        url: `/businesses/${businessId}/suppliers/${id}/adjustment`,
        method: "POST",
        data,
      }),
  });
}

export interface SupplierLedgerParams {
  page: number;
  limit: number;
  type?: SupplierLedgerEntry["type"];
  from?: string;
  to?: string;
}

export function useSupplierLedger(businessId: string, supplierId: string, params: SupplierLedgerParams) {
  return useQuery({
    queryKey: ["suppliers", businessId, supplierId, "ledger", params],
    queryFn: () =>
      customInstance<PaginatedSupplierLedger & { openingBalance?: number }>({
        url: `/businesses/${businessId}/suppliers/${supplierId}/ledger`,
        method: "GET",
        params,
      }),
    enabled: !!businessId && !!supplierId,
  });
}

export function useInvalidateSupplierLedger(businessId: string, supplierId: string) {
  const queryClient = useQueryClient();
  return () => {
    queryClient.invalidateQueries({ queryKey: ["suppliers", businessId, supplierId, "ledger"] });
    queryClient.invalidateQueries({ queryKey: ["suppliers", businessId] });
  };
}
