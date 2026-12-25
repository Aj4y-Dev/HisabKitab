"use client";

import { useQuery } from "@tanstack/react-query";
import { customInstance } from "@/api/axios-instance";
import type { ReportsSummary } from "@/api/manual-types";

const MOCKING_ENABLED = process.env.NEXT_PUBLIC_API_MOCKING === "enabled";

interface SalesBucket {
  period: string;
  cash: number;
  credit: number;
  total: number;
  invoiceCount: number;
}

interface BackendSalesSummary {
  buckets: SalesBucket[];
}

interface BackendProductPerformance {
  products: { productId: string; productName: string; unitsSold: number; revenue: number }[];
}

interface BackendProfitEstimate {
  revenue: number;
  cogs: number;
  expenses: number;
  profit: number;
}

interface BackendProductCostRow {
  productId: string;
  productName: string;
  avgUnitCost: number;
  totalQuantityPurchased: number;
}

interface BackendReceivablesAging {
  customers: {
    customerId: string;
    customerName: string;
    current: number;
    days31To60: number;
    days61To90: number;
    days90Plus: number;
    total: number;
  }[];
}

interface BackendPayablesBySupplier {
  suppliers: { supplierId: string; supplierName: string; outstanding: number }[];
}

interface BackendExpensesByCategory {
  categories: { category: string; total: number }[];
}

async function fetchRealReportsSummary(
  businessId: string,
  params: { from?: string; to?: string },
): Promise<ReportsSummary> {
  const dateParams = {
    ...(params.from ? { from: params.from } : {}),
    ...(params.to ? { to: params.to } : {}),
  };

  const results = await Promise.allSettled([
    customInstance<BackendSalesSummary>({
      url: `/businesses/${businessId}/reports/sales-summary`,
      method: "GET",
      params: { ...dateParams, groupBy: "day" },
    }),
    customInstance<BackendSalesSummary>({
      url: `/businesses/${businessId}/reports/sales-summary`,
      method: "GET",
      params: { ...dateParams, groupBy: "week" },
    }),
    customInstance<BackendSalesSummary>({
      url: `/businesses/${businessId}/reports/sales-summary`,
      method: "GET",
      params: { ...dateParams, groupBy: "month" },
    }),
    customInstance<BackendProductPerformance>({
      url: `/businesses/${businessId}/reports/product-performance`,
      method: "GET",
      params: dateParams,
    }),
    customInstance<BackendProfitEstimate>({
      url: `/businesses/${businessId}/reports/profit-estimate`,
      method: "GET",
      params: dateParams,
    }),
    customInstance<BackendProductCostRow[]>({
      url: `/businesses/${businessId}/reports/product-costs`,
      method: "GET",
    }),
    customInstance<BackendReceivablesAging>({
      url: `/businesses/${businessId}/reports/receivables-aging`,
      method: "GET",
    }),
    customInstance<BackendPayablesBySupplier>({
      url: `/businesses/${businessId}/reports/payables-by-supplier`,
      method: "GET",
    }),
    customInstance<BackendExpensesByCategory>({
      url: `/businesses/${businessId}/reports/expenses-by-category`,
      method: "GET",
      params: dateParams,
    }),
  ]);

  const [
    dailyRes,
    weeklyRes,
    monthlyRes,
    productsRes,
    profitRes,
    costsRes,
    receivablesRes,
    payablesRes,
    expensesRes,
  ] = results;

  // Propagate error if core non-owner-restricted reports all fail (e.g. 401/403/network).
  const coreResults = [dailyRes, weeklyRes, monthlyRes, productsRes, receivablesRes, payablesRes, expensesRes];
  if (coreResults.every((r) => r.status === "rejected")) {
    const firstRejected = coreResults.find((r) => r.status === "rejected");
    if (firstRejected?.status === "rejected") throw firstRejected.reason;
  }

  const daily = dailyRes.status === "fulfilled" ? dailyRes.value.buckets : [];
  const weekly = weeklyRes.status === "fulfilled" ? weeklyRes.value.buckets : [];
  const monthly = monthlyRes.status === "fulfilled" ? monthlyRes.value.buckets : [];
  const products = productsRes.status === "fulfilled" ? productsRes.value.products : [];
  const profit = profitRes.status === "fulfilled" ? profitRes.value : null;
  const costs = costsRes.status === "fulfilled" ? costsRes.value : [];
  const receivables = receivablesRes.status === "fulfilled" ? receivablesRes.value.customers : [];
  const payables = payablesRes.status === "fulfilled" ? payablesRes.value.suppliers : [];
  const expenses = expensesRes.status === "fulfilled" ? expensesRes.value.categories : [];

  const now = new Date().toISOString();
  return {
    range: { from: params.from ?? "", to: params.to ?? now },
    sales: {
      daily: daily.map((b) => ({ date: b.period, cash: b.cash, credit: b.credit, total: b.total })),
      weekly: weekly.map((b) => ({ weekStart: b.period, cash: b.cash, credit: b.credit, total: b.total })),
      monthly: monthly.map((b) => ({ month: b.period, cash: b.cash, credit: b.credit, total: b.total })),
    },
    products: products.map((p) => ({
      productId: p.productId,
      name: p.productName,
      unitsSold: p.unitsSold,
      revenue: p.revenue,
    })),
    profitEstimate: profit
      ? {
          revenue: profit.revenue,
          costOfGoods: profit.cogs,
          expenses: profit.expenses,
          estimatedProfit: profit.profit,
        }
      : { revenue: 0, costOfGoods: 0, expenses: 0, estimatedProfit: 0 },
    costs: costs.map((c) => ({
      productId: c.productId,
      name: c.productName,
      averageCost: c.avgUnitCost,
      currentSellingPrice: 0,
      marginPercent: 0,
    })),
    expensesByCategory: expenses,
    receivablesAging: receivables.map((r) => ({
      customerId: r.customerId,
      customerName: r.customerName,
      outstanding: r.total,
      bucket0to30: r.current,
      bucket31to60: r.days31To60,
      bucket61to90: r.days61To90,
      bucket90Plus: r.days90Plus,
    })),
    payablesBySupplier: payables,
  };
}

/**
 * Fetches business report data. Uses the mock aggregate in mock mode and
 * composes the split backend report endpoints (with partial-failure tolerance
 * for OWNER/ADMIN-only profit/cost endpoints) against the real API.
 */
export function useReportsSummary(businessId: string, params: { from?: string; to?: string }) {
  return useQuery({
    queryKey: ["reports", businessId, params],
    queryFn: () =>
      MOCKING_ENABLED
        ? customInstance<ReportsSummary>({ url: `/businesses/${businessId}/reports`, method: "GET", params })
        : fetchRealReportsSummary(businessId, params),
    enabled: !!businessId,
  });
}
