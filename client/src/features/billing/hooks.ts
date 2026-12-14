"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { customInstance } from "@/api/axios-instance";
import type {
  PaginatedPayments,
  PaymentHistoryEntry,
  CheckoutResponse,
  CheckStatusResponse,
  DowngradePreview,
  Plan,
} from "@/api/manual-types";
import type { CreateCheckoutDtoGateway } from "@/api/generated/models/createCheckoutDtoGateway";

/** docs/backend-gaps.md gap #33 — no real payment-history endpoint exists. */
export function usePaymentHistory(page = 1, limit = 10) {
  return useQuery({
    queryKey: ["subscription-payments", page, limit],
    queryFn: () =>
      customInstance<PaginatedPayments>({
        url: `/subscription/payments`,
        method: "GET",
        params: { page, limit },
      }),
  });
}

export function usePaymentDetail(id: string | null) {
  return useQuery({
    queryKey: ["subscription-payments", "one", id],
    queryFn: () => customInstance<PaymentHistoryEntry>({ url: `/subscription/payments/${id}`, method: "GET" }),
    enabled: !!id,
  });
}

export function useInvalidateBilling() {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({ queryKey: ["subscription-payments"] });
    void queryClient.invalidateQueries({ queryKey: ["/subscription/me"] });
  };
}

/** The real `POST /subscription/checkout` — Swagger leaves its response untyped, this is this mock's target shape (gap #33). */
export function useCheckout() {
  return useMutation({
    mutationFn: (data: { planId: string; billingCycle: "monthly" | "yearly"; gateway: CreateCheckoutDtoGateway }) =>
      customInstance<CheckoutResponse>({ url: `/subscription/checkout`, method: "POST", data }),
  });
}

/** The real `POST /subscription/payments/:id/check-status` — same untyped-response gap. */
export function useCheckPaymentStatus() {
  return useMutation({
    mutationFn: (paymentId: string) =>
      customInstance<CheckStatusResponse>({ url: `/subscription/payments/${paymentId}/check-status`, method: "POST" }),
  });
}

/** `POST /subscription/downgrade` — no real endpoint exists (gap #33); schedules a plan change for period end. */
export function useScheduleDowngrade() {
  return useMutation({
    mutationFn: (data: { planId: string; billingCycle: "monthly" | "yearly" }) =>
      customInstance<{ message: string }>({ url: `/subscription/downgrade`, method: "POST", data }),
  });
}

export function useCancelScheduledDowngrade() {
  return useMutation({
    mutationFn: () => customInstance<{ message: string }>({ url: `/subscription/downgrade/cancel`, method: "POST" }),
  });
}

/**
 * Not a network call — the "what will be over the new plan's limits"
 * preview is a plain comparison of the current SubscriptionMe.usage
 * (already fetched for the usage rows above it on the page) against the
 * target plan's entitlements (already fetched for the plan comparison
 * table), so a dedicated preview endpoint would just be re-serving data
 * the client already has.
 */
export function buildDowngradePreview(
  usage: Record<string, { used: number; limit: number | null }>,
  targetPlan: Plan,
  effectiveAt: string,
): DowngradePreview {
  const ENTITLEMENT_BY_USAGE_KEY: Record<string, { key: keyof Plan["entitlements"]; label: string }> = {
    business: { key: "maxBusinesses", label: "businesses" },
    staff: { key: "maxStaffPerBusiness", label: "staff" },
    product: { key: "maxProductsPerBusiness", label: "products" },
    invoicesThisMonth: { key: "maxInvoicesPerMonth", label: "invoices a month" },
  };

  const overLimitItems: DowngradePreview["overLimitItems"] = [];
  for (const [resource, mapping] of Object.entries(ENTITLEMENT_BY_USAGE_KEY)) {
    const current = usage[resource]?.used ?? 0;
    const newLimit = targetPlan.entitlements[mapping.key];
    if (newLimit >= 0 && current > newLimit) {
      overLimitItems.push({ resource, label: mapping.label, current, newLimit });
    }
  }

  return {
    targetPlan: { id: targetPlan.id, type: targetPlan.type, name: targetPlan.name },
    effectiveAt,
    overLimitItems,
  };
}
