/**
 * Reports aggregate — no real endpoint exists for this at all (new gap,
 * see docs/backend-gaps.md). One response for every tab, computed from
 * the same seeded dataset backing the dashboard/invoices/purchases/
 * expenses — same "single endpoint, not client composition" rule as the
 * dashboard (gap #13) and the flat stock log (gap #5), so every tab
 * agrees with those other pages for the same date range by construction.
 */
import { http, HttpResponse } from "msw";
import { TENANT_API_BASE } from "./api-base";
import type { RequestHandler } from "msw";
import { getDataset } from "./business-dataset";
import { getScenario } from "./scenario";
import { applySlowScenario, rotatingError } from "./scenario-responses";
import type { ReportsSummary } from "@/api/manual-types";

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function startOfDay(d: Date): Date {
  const r = new Date(d);
  r.setHours(0, 0, 0, 0);
  return r;
}

function startOfWeek(d: Date): Date {
  const r = startOfDay(d);
  const dow = r.getDay();
  r.setDate(r.getDate() - dow);
  return r;
}

export function reportsHandlers(): RequestHandler[] {
  return [
    http.get(`${TENANT_API_BASE}/businesses/:businessId/reports`, async ({ params, request }) => {
      await applySlowScenario();
      const scenario = getScenario();
      if (scenario === "errors") return rotatingError("reports-summary");

      const dataset = getDataset(String(params.businessId));
      const url = new URL(request.url);
      const now = new Date();
      const to = url.searchParams.get("to") ? new Date(url.searchParams.get("to")!) : now;
      const from = url.searchParams.get("from") ? new Date(url.searchParams.get("from")!) : startOfDay(new Date(now.getTime() - 29 * 86_400_000));

      if (scenario === "empty") {
        return HttpResponse.json({
          range: { from: from.toISOString(), to: to.toISOString() },
          sales: { daily: [], weekly: [], monthly: [] },
          products: [],
          profitEstimate: { revenue: 0, costOfGoods: 0, expenses: 0, estimatedProfit: 0 },
          costs: [],
          expensesByCategory: [],
          receivablesAging: [],
          payablesBySupplier: [],
        } satisfies ReportsSummary);
      }

      const inRange = (iso: string) => {
        const t = new Date(iso).getTime();
        return t >= from.getTime() && t <= to.getTime();
      };

      const countedInvoices = dataset.invoices.filter((i) => i.status !== "DRAFT" && i.status !== "CANCELLED");
      const rangedInvoices = countedInvoices.filter((i) => inRange(i.createdAt));

      // --- Sales: daily/weekly/monthly cash vs credit ---
      const dailyMap = new Map<string, { cash: number; credit: number }>();
      for (const inv of rangedInvoices) {
        const key = startOfDay(new Date(inv.createdAt)).toISOString().slice(0, 10);
        const entry = dailyMap.get(key) ?? { cash: 0, credit: 0 };
        if (inv.paymentMethod === "CREDIT") entry.credit += inv.total;
        else entry.cash += inv.total;
        dailyMap.set(key, entry);
      }
      const daily = [...dailyMap.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([date, v]) => ({ date, cash: round2(v.cash), credit: round2(v.credit), total: round2(v.cash + v.credit) }));

      const weeklyMap = new Map<string, { cash: number; credit: number }>();
      for (const inv of rangedInvoices) {
        const key = startOfWeek(new Date(inv.createdAt)).toISOString().slice(0, 10);
        const entry = weeklyMap.get(key) ?? { cash: 0, credit: 0 };
        if (inv.paymentMethod === "CREDIT") entry.credit += inv.total;
        else entry.cash += inv.total;
        weeklyMap.set(key, entry);
      }
      const weekly = [...weeklyMap.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([weekStart, v]) => ({ weekStart, cash: round2(v.cash), credit: round2(v.credit), total: round2(v.cash + v.credit) }));

      const monthlyMap = new Map<string, { cash: number; credit: number }>();
      for (const inv of rangedInvoices) {
        const key = inv.createdAt.slice(0, 7);
        const entry = monthlyMap.get(key) ?? { cash: 0, credit: 0 };
        if (inv.paymentMethod === "CREDIT") entry.credit += inv.total;
        else entry.cash += inv.total;
        monthlyMap.set(key, entry);
      }
      const monthly = [...monthlyMap.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([month, v]) => ({ month, cash: round2(v.cash), credit: round2(v.credit), total: round2(v.cash + v.credit) }));

      // --- Products: units sold + revenue within range ---
      const productTotals = new Map<string, { name: string; unitsSold: number; revenue: number }>();
      let costOfGoods = 0;
      for (const inv of rangedInvoices) {
        for (const item of inv.items) {
          const entry = productTotals.get(item.productId) ?? { name: item.product?.name ?? "Unknown", unitsSold: 0, revenue: 0 };
          entry.unitsSold += item.quantity;
          entry.revenue += item.lineTotal;
          productTotals.set(item.productId, entry);
          const product = dataset.products.find((p) => p.id === item.productId);
          costOfGoods += (product?.purchasePrice ?? 0) * item.quantity;
        }
      }
      const products = [...productTotals.entries()]
        .map(([productId, v]) => ({ productId, name: v.name, unitsSold: v.unitsSold, revenue: round2(v.revenue) }))
        .sort((a, b) => b.revenue - a.revenue);

      // --- Profit estimate ---
      const revenue = round2(rangedInvoices.reduce((s, i) => s + i.total, 0));
      const rangedExpenses = dataset.expenses.filter((e) => inRange(e.date));
      const expensesTotal = round2(rangedExpenses.reduce((s, e) => s + e.amount, 0));
      const profitEstimate = {
        revenue,
        costOfGoods: round2(costOfGoods),
        expenses: expensesTotal,
        estimatedProfit: round2(revenue - costOfGoods - expensesTotal),
      };

      // --- Costs: average purchase cost per product (owner/admin-gated client-side) ---
      const costMap = new Map<string, { name: string; totalCost: number; totalQty: number; sellingPrice: number }>();
      for (const p of dataset.purchases) {
        if (p.status === "CANCELLED") continue;
        for (const item of p.items) {
          const entry = costMap.get(item.productId) ?? {
            name: item.product?.name ?? "Unknown",
            totalCost: 0,
            totalQty: 0,
            sellingPrice: dataset.products.find((pr) => pr.id === item.productId)?.sellingPrice ?? 0,
          };
          entry.totalCost += item.lineTotal;
          entry.totalQty += item.quantity;
          costMap.set(item.productId, entry);
        }
      }
      const costs = [...costMap.entries()]
        .map(([productId, v]) => {
          const averageCost = v.totalQty > 0 ? round2(v.totalCost / v.totalQty) : 0;
          const marginPercent = v.sellingPrice > 0 ? Math.round(((v.sellingPrice - averageCost) / v.sellingPrice) * 100) : 0;
          return { productId, name: v.name, averageCost, currentSellingPrice: v.sellingPrice, marginPercent };
        })
        .sort((a, b) => b.marginPercent - a.marginPercent);

      // --- Expenses by category within range ---
      const expenseCatTotals = new Map<string, number>();
      for (const e of rangedExpenses) expenseCatTotals.set(e.category, round2((expenseCatTotals.get(e.category) ?? 0) + e.amount));
      const expensesByCategory = [...expenseCatTotals.entries()]
        .map(([category, total]) => ({ category, total }))
        .sort((a, b) => b.total - a.total);

      // --- Receivables aging: unpaid/partial credit invoices, bucketed by age ---
      const agingByCustomer = new Map<string, { customerName: string; buckets: [number, number, number, number] }>();
      const nowMs = Date.now();
      for (const inv of dataset.invoices) {
        if (inv.paymentMethod !== "CREDIT" || !inv.customerId) continue;
        if (inv.status !== "ISSUED" && inv.status !== "PARTIALLY_PAID") continue;
        const due = round2(inv.total - inv.amountPaid);
        if (due <= 0) continue;
        const ageDays = Math.floor((nowMs - new Date(inv.createdAt).getTime()) / 86_400_000);
        const entry = agingByCustomer.get(inv.customerId) ?? {
          customerName: inv.customer?.name ?? "Customer",
          buckets: [0, 0, 0, 0] as [number, number, number, number],
        };
        if (ageDays <= 30) entry.buckets[0] += due;
        else if (ageDays <= 60) entry.buckets[1] += due;
        else if (ageDays <= 90) entry.buckets[2] += due;
        else entry.buckets[3] += due;
        agingByCustomer.set(inv.customerId, entry);
      }
      const receivablesAging = [...agingByCustomer.entries()].map(([customerId, v]) => ({
        customerId,
        customerName: v.customerName,
        outstanding: round2(v.buckets[0] + v.buckets[1] + v.buckets[2] + v.buckets[3]),
        bucket0to30: round2(v.buckets[0]),
        bucket31to60: round2(v.buckets[1]),
        bucket61to90: round2(v.buckets[2]),
        bucket90Plus: round2(v.buckets[3]),
      }));

      // --- Payables by supplier ---
      const payablesBySupplier = dataset.suppliers
        .filter((s) => s.outstanding > 0)
        .map((s) => ({ supplierId: s.id, supplierName: s.name, outstanding: s.outstanding }));

      const body: ReportsSummary = {
        range: { from: from.toISOString(), to: to.toISOString() },
        sales: { daily, weekly, monthly },
        products,
        profitEstimate,
        costs,
        expensesByCategory,
        receivablesAging,
        payablesBySupplier,
      };
      return HttpResponse.json(body);
    }),
  ];
}
