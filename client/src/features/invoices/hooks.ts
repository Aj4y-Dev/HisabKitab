"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { customInstance } from "@/api/axios-instance";
import type { Invoice } from "@/api/generated/models/invoice";
import type { InvoicePaymentMethod } from "@/api/generated/models/invoicePaymentMethod";
import type { InvoiceStatus } from "@/api/generated/models/invoiceStatus";

/** Invoice + the mock's computed `amountPaid` — docs/backend-gaps.md gap #20. */
export type InvoiceRow = Invoice & { amountPaid: number };

export interface InvoiceListParams {
  page?: number;
  limit?: number;
  search?: string;
  status?: InvoiceStatus;
  paymentMethod?: InvoicePaymentMethod;
  customerId?: string;
  from?: string;
  to?: string;
}

export interface InvoiceListResponse {
  data: InvoiceRow[];
  meta: { page: number; limit: number; total: number };
  summary: { totalSales: number; collected: number; due: number };
}

export function useInvoicesList(businessId: string, params: InvoiceListParams) {
  return useQuery({
    queryKey: ["invoices", businessId, params],
    queryFn: () =>
      customInstance<InvoiceListResponse>({ url: `/businesses/${businessId}/invoices`, method: "GET", params }),
    enabled: !!businessId,
    placeholderData: (prev) => prev,
  });
}

export function useInvoice(businessId: string, id: string) {
  return useQuery({
    queryKey: ["invoices", businessId, "one", id],
    queryFn: () => customInstance<InvoiceRow>({ url: `/businesses/${businessId}/invoices/${id}`, method: "GET" }),
    enabled: !!businessId && !!id,
  });
}

export function useInvalidateInvoices(businessId: string) {
  const queryClient = useQueryClient();
  return () => {
    queryClient.invalidateQueries({ queryKey: ["invoices", businessId] });
    queryClient.invalidateQueries({ queryKey: ["products", businessId] });
    queryClient.invalidateQueries({ queryKey: ["stock-transactions", businessId] });
    queryClient.invalidateQueries({ queryKey: ["customers", businessId] });
    queryClient.invalidateQueries({ queryKey: ["khata", businessId] });
    queryClient.invalidateQueries({ queryKey: ["dashboard-summary", businessId] });
  };
}

export interface InvoiceLineInput {
  productId: string;
  quantity: number;
  unitPrice?: number;
  discount?: number;
}

export interface CreateInvoiceInput {
  customerId?: string;
  paymentMethod: InvoicePaymentMethod;
  invoiceDiscount?: number;
  notes?: string;
  status?: "DRAFT" | "ISSUED";
  items: InvoiceLineInput[];
  cashReceivedNow?: number;
}

export function useCreateInvoice(businessId: string) {
  return useMutation({
    mutationFn: (data: CreateInvoiceInput) =>
      customInstance<InvoiceRow & { warnings: string[] }>({
        url: `/businesses/${businessId}/invoices`,
        method: "POST",
        data,
      }),
  });
}

export function useUpdateInvoiceStatus(businessId: string) {
  return useMutation({
    mutationFn: ({ id, status, reason }: { id: string; status: InvoiceStatus; reason?: string }) =>
      customInstance<InvoiceRow>({
        url: `/businesses/${businessId}/invoices/${id}/status`,
        method: "PATCH",
        data: { status, reason },
      }),
  });
}
