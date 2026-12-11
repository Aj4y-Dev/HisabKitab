"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { Download, Printer } from "lucide-react";
import PageHeader from "@/components/ui/page-header";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import DateRangePicker from "@/components/ui/date-range-picker";
import type { DateRange } from "@/components/ui/calendar";
import ChartWrapper from "@/components/ui/chart-wrapper";
import FeatureLocked from "@/components/ui/feature-locked";
import NoViewAccess from "@/components/ui/no-view-access";
import { useSubscriptionMeControllerMe } from "@/api/generated/subscription/subscription";
import { publishApiError } from "@/lib/api-error-bus";
import { usePermissions } from "@/features/permissions/use-permissions";
import { useReportsSummary } from "@/features/reports/hooks";
import { buildCsv, downloadCsv } from "@/utils/csv";
import { formatMoney } from "@/utils/format";
import type { SubscriptionMe } from "@/api/manual-types";

type Tab = "sales" | "products" | "profit" | "costs" | "expenses" | "receivables" | "payables";

const TAB_LABEL: Record<Tab, string> = {
  sales: "Sales",
  products: "Products",
  profit: "Profit estimate",
  costs: "Costs",
  expenses: "Expenses",
  receivables: "Receivables aging",
  payables: "Payables",
};

export default function ReportsPage() {
  const { businessId } = useParams<{ businessId: string }>();
  const { can, effective } = usePermissions(businessId);
  const canViewCosts = can("staff", "delete"); // proxy for owner/admin — see docs/backend-gaps.md note on this page
  const canView = !effective || can("reports", "view");

  const { data: subscriptionData } = useSubscriptionMeControllerMe();
  const subscription = subscriptionData as unknown as SubscriptionMe | undefined;
  const reportsEnabled = subscription?.features.reports_enabled ?? false;
  const canExport = subscription?.features.export_enabled ?? false;

  const [tab, setTab] = useState<Tab>("sales");
  const [range, setRange] = useState<DateRange>({ from: null, to: null });

  const { data, isLoading } = useReportsSummary(businessId, {
    from: range.from?.toISOString(),
    to: range.to?.toISOString(),
  });

  if (!subscriptionData) return null;
  if (!canView) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Reports" description="Sales, products, profit, and more." />
        <NoViewAccess resource="reports" />
      </div>
    );
  }
  if (!reportsEnabled) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Reports" description="Sales, products, profit, and more." />
        <FeatureLocked feature="Reports" planExpired={subscription?.status === "expired"} />
      </div>
    );
  }

  function handleExport(filename: string, rows: Record<string, unknown>[]) {
    if (!canExport || rows.length === 0) {
      if (!canExport) publishApiError({ code: "FEATURE_NOT_IN_PLAN", feature: "CSV export", planExpired: false });
      return;
    }
    const columns = Object.keys(rows[0]).map((key) => ({ header: key, value: (row: Record<string, unknown>) => row[key] }));
    downloadCsv(filename, buildCsv(rows, columns));
  }

  const printHref = `/print/reports/${businessId}/${tab}?from=${range.from?.toISOString() ?? ""}&to=${range.to?.toISOString() ?? ""}`;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Reports" description="Sales, products, profit, and more — all for the same date range.">
        <DateRangePicker value={range} onChange={setRange} />
      </PageHeader>

      <Tabs value={tab} onValueChange={(v) => setTab(v as Tab)}>
        <TabsList className="flex-wrap">
          {(Object.keys(TAB_LABEL) as Tab[])
            .filter((t) => t !== "costs" || canViewCosts)
            .map((t) => (
              <TabsTrigger key={t} value={t}>{TAB_LABEL[t]}</TabsTrigger>
            ))}
        </TabsList>

        <div className="mt-4 flex items-center justify-end gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              if (!data) return;
              if (tab === "sales") handleExport("sales.csv", data.sales.daily);
              else if (tab === "products") handleExport("products.csv", data.products);
              else if (tab === "costs") handleExport("costs.csv", data.costs);
              else if (tab === "expenses") handleExport("expenses-by-category.csv", data.expensesByCategory);
              else if (tab === "receivables") handleExport("receivables-aging.csv", data.receivablesAging);
              else if (tab === "payables") handleExport("payables.csv", data.payablesBySupplier);
            }}
          >
            <Download size={14} />
            Export CSV
          </Button>
          <Link href={printHref} target="_blank" className={buttonVariants({ size: "sm", variant: "outline" })}>
            <Printer size={14} />
            Print
          </Link>
        </div>

        {isLoading || !data ? (
          <p className="py-10 text-center text-sm text-muted-foreground">Loading…</p>
        ) : (
          <>
            <TabsContent value="sales" className="mt-4 flex flex-col gap-4">
              <Card>
                <CardContent>
                  <ChartWrapper
                    data={data.sales.daily.map((d) => ({ date: d.date.slice(5), cash: d.cash, credit: d.credit }))}
                    xKey="date"
                    series={[
                      { key: "cash", label: "Cash/digital", type: "bar" },
                      { key: "credit", label: "Credit", type: "bar" },
                    ]}
                  />
                </CardContent>
              </Card>
              <SimpleTable
                columns={["Date", "Cash/digital", "Credit", "Total"]}
                rows={data.sales.daily.map((d) => [d.date, formatMoney(d.cash), formatMoney(d.credit), formatMoney(d.total)])}
              />
            </TabsContent>

            <TabsContent value="products" className="mt-4 flex flex-col gap-4">
              <Card>
                <CardContent>
                  <ChartWrapper
                    data={data.products.slice(0, 10).map((p) => ({ name: p.name, revenue: p.revenue }))}
                    xKey="name"
                    series={[{ key: "revenue", label: "Revenue", type: "bar" }]}
                  />
                </CardContent>
              </Card>
              <SimpleTable
                columns={["Product", "Units sold", "Revenue"]}
                rows={data.products.map((p) => [p.name, String(p.unitsSold), formatMoney(p.revenue)])}
              />
            </TabsContent>

            <TabsContent value="profit" className="mt-4 flex flex-col gap-4">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <StatCard label="Revenue" value={formatMoney(data.profitEstimate.revenue)} />
                <StatCard label="Cost of goods" value={formatMoney(data.profitEstimate.costOfGoods)} tone="danger" />
                <StatCard label="Expenses" value={formatMoney(data.profitEstimate.expenses)} tone="danger" />
                <StatCard label="Estimated profit" value={formatMoney(data.profitEstimate.estimatedProfit)} tone="success" />
              </div>
              <p className="text-xs text-muted-foreground">
                Estimate — revenue minus cost of goods (at average purchase cost) minus logged expenses. Not an audited figure.
              </p>
            </TabsContent>

            {canViewCosts && (
              <TabsContent value="costs" className="mt-4 flex flex-col gap-4">
                <SimpleTable
                  columns={["Product", "Average cost", "Selling price", "Margin"]}
                  rows={data.costs.map((c) => [c.name, formatMoney(c.averageCost), formatMoney(c.currentSellingPrice), `${c.marginPercent}%`])}
                />
              </TabsContent>
            )}

            <TabsContent value="expenses" className="mt-4 flex flex-col gap-4">
              <Card>
                <CardContent>
                  <ChartWrapper
                    data={data.expensesByCategory.map((c) => ({ category: c.category, total: c.total }))}
                    xKey="category"
                    series={[{ key: "total", label: "Total", type: "bar" }]}
                  />
                </CardContent>
              </Card>
              <SimpleTable
                columns={["Category", "Total"]}
                rows={data.expensesByCategory.map((c) => [c.category, formatMoney(c.total)])}
              />
            </TabsContent>

            <TabsContent value="receivables" className="mt-4 flex flex-col gap-4">
              <SimpleTable
                columns={["Customer", "0-30 days", "31-60 days", "61-90 days", "90+ days", "Outstanding"]}
                rows={data.receivablesAging.map((r) => [
                  r.customerName,
                  formatMoney(r.bucket0to30),
                  formatMoney(r.bucket31to60),
                  formatMoney(r.bucket61to90),
                  formatMoney(r.bucket90Plus),
                  formatMoney(r.outstanding),
                ])}
              />
            </TabsContent>

            <TabsContent value="payables" className="mt-4 flex flex-col gap-4">
              <SimpleTable
                columns={["Supplier", "Outstanding"]}
                rows={data.payablesBySupplier.map((p) => [p.supplierName, formatMoney(p.outstanding)])}
              />
            </TabsContent>
          </>
        )}
      </Tabs>
    </div>
  );
}

function StatCard({ label, value, tone }: { label: string; value: string; tone?: "danger" | "success" }) {
  const toneClass = tone === "danger" ? "text-red-600 dark:text-red-400" : tone === "success" ? "text-emerald-600 dark:text-emerald-400" : "";
  return (
    <Card><CardContent className="flex flex-col gap-1">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className={`text-xl font-semibold ${toneClass}`}>{value}</p>
    </CardContent></Card>
  );
}

function SimpleTable({ columns, rows }: { columns: string[]; rows: string[][] }) {
  if (rows.length === 0) {
    return <p className="py-8 text-center text-sm text-muted-foreground">No data in this range yet.</p>;
  }
  return (
    <div className="overflow-x-auto rounded-xl border border-border dark:border-dark-border">
      <table className="w-full min-w-[480px] text-sm">
        <thead>
          <tr className="border-b border-border bg-pale-blue-grey/40 text-left text-xs font-semibold text-muted-foreground dark:border-dark-border dark:bg-dark-surface-2">
            {columns.map((c, i) => (
              <th key={c} className={`px-4 py-2.5 ${i > 0 ? "text-right" : ""}`}>{c}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i} className="border-b border-border last:border-0 dark:border-dark-border">
              {row.map((cell, j) => (
                <td key={j} className={`px-4 py-2.5 tabular-nums ${j > 0 ? "text-right" : "font-medium text-charcoal dark:text-dark-text"}`}>
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
