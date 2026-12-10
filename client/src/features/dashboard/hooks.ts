"use client";

import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { customInstance } from "@/api/axios-instance";
import { useBusinessControllerFindOne } from "@/api/generated/businesses/businesses";
import { useCustomerControllerFindAll } from "@/api/generated/customers/customers";
import { useStaffControllerFindAll } from "@/api/generated/staff/staff";
import type { PagedResponse } from "@/features/products/hooks";
import type { Product } from "@/api/generated/models/product";

/** docs/backend-gaps.md gap #13. */
export interface DashboardSummary {
  range: { from: string; to: string };
  sales: { total: number; previousTotal: number; changePercent: number };
  cashVsCredit: { cash: number; credit: number };
  receivables: { total: number };
  payables: { total: number };
  salesTrend: { date: string; total: number; previousTotal: number }[];
  needsAttention: {
    lowStockCount: number;
    outOfStockCount: number;
    overdueCustomerCreditCount: number;
    unpaidSupplierPurchasesCount: number;
    draftInvoicesCount: number;
  };
  recentInvoices: {
    id: string;
    invoiceNumber: string;
    customerName: string;
    total: number;
    status: string;
    createdAt: string;
  }[];
  topProducts: { productId: string; name: string; unitsSold: number; revenue: number }[];
}

export interface DashboardRangeParams {
  from?: string;
  to?: string;
  trendDays?: 7 | 30;
}

export interface SetupStep {
  key: string;
  label: string;
  done: boolean;
  href: string;
}

const DISMISS_KEY_PREFIX = "hisabkitab-setup-checklist-dismissed-";

/**
 * Drives the "new business" setup checklist — Add product / Add customer /
 * Create first sale / Invite staff / Complete business profile. Shown (and
 * replaces the rest of the dashboard body) while fewer than 3 steps are
 * done and the user hasn't dismissed it; hides itself permanently (per
 * business, via localStorage) once either condition is met.
 */
export function useSetupChecklist(businessId: string) {
  const { data: business } = useBusinessControllerFindOne(businessId);
  const { data: customers } = useCustomerControllerFindAll(businessId);
  const { data: staffRes } = useStaffControllerFindAll(businessId);
  const { data: productsRes } = useQuery({
    queryKey: ["products", businessId, "checklist-count"],
    queryFn: () =>
      customInstance<PagedResponse<Product>>({
        url: `/businesses/${businessId}/products`,
        method: "GET",
        params: { limit: 1 },
      }),
    enabled: !!businessId,
  });
  const { data: invoicesRes } = useQuery({
    queryKey: ["invoices", businessId, "checklist-count"],
    queryFn: () =>
      customInstance<{ meta: { total: number } }>({
        url: `/businesses/${businessId}/invoices`,
        method: "GET",
        params: { limit: 1 },
      }),
    enabled: !!businessId,
  });

  const [dismissed, setDismissed] = useState(false);
  useEffect(() => {
    // Reading localStorage must happen post-mount (SSR has no access to it).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setDismissed(localStorage.getItem(DISMISS_KEY_PREFIX + businessId) === "true");
  }, [businessId]);

  const hasProfile = !!(business?.address?.trim() && business?.panNumber?.trim());

  const steps: SetupStep[] = [
    {
      key: "product",
      label: "Add your first product",
      done: (productsRes?.meta.total ?? 0) > 0,
      href: `/dashboard/b/${businessId}/products/new`,
    },
    {
      key: "customer",
      label: "Add a customer",
      done: (customers?.length ?? 0) > 0,
      href: `/dashboard/b/${businessId}/customers`,
    },
    {
      key: "sale",
      label: "Create your first sale",
      done: (invoicesRes?.meta.total ?? 0) > 0,
      href: `/dashboard/b/${businessId}/invoices/new`,
    },
    {
      key: "staff",
      label: "Invite staff",
      done: (staffRes?.length ?? 0) > 0,
      href: `/dashboard/b/${businessId}/staff`,
    },
    {
      key: "profile",
      label: "Complete business profile",
      done: hasProfile,
      href: `/dashboard/settings/business`,
    },
  ];

  const completedCount = steps.filter((s) => s.done).length;
  const loaded = !!business && !!customers && !!staffRes && !!productsRes && !!invoicesRes;
  const shouldShow = loaded && completedCount < 3 && !dismissed;

  function dismiss() {
    localStorage.setItem(DISMISS_KEY_PREFIX + businessId, "true");
    setDismissed(true);
  }

  return { steps, completedCount, shouldShow, dismiss, loaded };
}

export function useDashboardSummary(businessId: string, params: DashboardRangeParams) {
  return useQuery({
    queryKey: ["dashboard-summary", businessId, params],
    queryFn: () =>
      customInstance<DashboardSummary>({
        url: `/businesses/${businessId}/dashboard`,
        method: "GET",
        params,
      }),
    enabled: !!businessId,
    placeholderData: (prev) => prev,
  });
}
