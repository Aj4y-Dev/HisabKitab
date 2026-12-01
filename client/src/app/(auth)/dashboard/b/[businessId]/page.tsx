"use client";

import { useParams } from "next/navigation";
import Link from "next/link";
import {
  TrendingUp,
  Wallet,
  AlertTriangle,
  ReceiptText,
  ArrowRight,
} from "lucide-react";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import PageHeader from "@/components/ui/page-header";
import StatCard from "@/components/ui/stat-card";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import EmptyState from "@/components/ui/empty-state";
import { useInvoiceControllerFindAll } from "@/api/generated/invoices/invoices";
import { useProductControllerFindAll } from "@/api/generated/products/products";
import { useCustomerControllerFindAll } from "@/api/generated/customers/customers";
import { formatMoney } from "@/utils/format";

function startOfDay(iso: string): string {
  return iso.slice(0, 10);
}

export default function BusinessOverviewPage() {
  const { businessId } = useParams<{ businessId: string }>();

  const { data: invoiceRes, isLoading: loadingInvoices } =
    useInvoiceControllerFindAll(businessId, { limit: 50 });
  const { data: lowStock } = useProductControllerFindAll(businessId, {
    lowStock: "true",
    limit: 100,
  });
  const { data: customers } = useCustomerControllerFindAll(businessId);

  const invoices = invoiceRes?.data ?? [];
  const today = startOfDay(new Date().toISOString());
  const monthPrefix = today.slice(0, 7);

  const todaySales = invoices
    .filter((inv) => startOfDay(inv.createdAt) === today)
    .reduce((sum, inv) => sum + inv.total, 0);
  const monthSales = invoices
    .filter((inv) => inv.createdAt.startsWith(monthPrefix))
    .reduce((sum, inv) => sum + inv.total, 0);
  const outstandingCredit = invoices
    .filter((inv) => inv.status === "PARTIALLY_PAID" || inv.status === "ISSUED")
    .reduce((sum, inv) => sum + inv.total, 0);

  const salesByDay = new Map<string, number>();
  for (const inv of invoices) {
    const day = startOfDay(inv.createdAt);
    salesByDay.set(day, (salesByDay.get(day) ?? 0) + inv.total);
  }
  const chartData = [...salesByDay.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-14)
    .map(([date, total]) => ({
      date: date.slice(5),
      total: Math.round(total),
    }));

  const recentInvoices = [...invoices]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 5);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Overview"
        description="Today's performance across this business."
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {loadingInvoices ? (
          Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-[94px] rounded-xl" />
          ))
        ) : (
          <>
            <StatCard
              label="Today's Sales"
              value={formatMoney(todaySales)}
              icon={TrendingUp}
              tone="blue"
            />
            <StatCard
              label="This Month's Sales"
              value={formatMoney(monthSales)}
              icon={ReceiptText}
              tone="green"
            />
            <StatCard
              label="Outstanding Credit"
              value={formatMoney(outstandingCredit)}
              icon={Wallet}
              tone="marigold"
            />
            <StatCard
              label="Low Stock Items"
              value={String(lowStock?.data?.length ?? 0)}
              icon={AlertTriangle}
              tone="red"
              alert={(lowStock?.data?.length ?? 0) > 0}
            />
          </>
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Sales (last 14 days)</CardTitle>
          </CardHeader>
          <CardContent>
            {chartData.length === 0 ? (
              <EmptyState
                icon={ReceiptText}
                title="No sales yet"
                description="Invoices you create will show up here."
              />
            ) : (
              <ResponsiveContainer width="100%" height={240}>
                <AreaChart data={chartData}>
                  <defs>
                    <linearGradient id="salesFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="var(--color-steel-blue)" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="var(--color-steel-blue)" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <XAxis dataKey="date" fontSize={12} tickLine={false} axisLine={false} />
                  <YAxis fontSize={12} tickLine={false} axisLine={false} width={40} />
                  <Tooltip
                    formatter={(value) => formatMoney(Number(value ?? 0))}
                  />
                  <Area
                    type="monotone"
                    dataKey="total"
                    stroke="var(--color-steel-blue)"
                    fill="url(#salesFill)"
                    strokeWidth={2}
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex items-center justify-between">
            <CardTitle>Recent Invoices</CardTitle>
            <Link
              href={`/dashboard/b/${businessId}/invoices`}
              className="flex items-center gap-1 text-xs font-medium text-steel-blue hover:text-sky-accent dark:text-sky-accent"
            >
              View all <ArrowRight size={12} />
            </Link>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            {recentInvoices.length === 0 ? (
              <EmptyState icon={ReceiptText} title="No invoices yet" />
            ) : (
              recentInvoices.map((inv) => (
                <Link
                  key={inv.id}
                  href={`/dashboard/b/${businessId}/invoices/${inv.id}`}
                  className="flex items-center justify-between rounded-lg px-2 py-1.5 -mx-2 hover:bg-pale-blue-grey dark:hover:bg-dark-surface-2"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-charcoal dark:text-dark-text">
                      {inv.invoiceNumber}
                    </p>
                    <p className="truncate text-xs text-muted dark:text-dark-muted">
                      {inv.customer?.name ?? "Walk-in customer"}
                    </p>
                  </div>
                  <span className="shrink-0 text-sm font-semibold text-charcoal dark:text-dark-text">
                    {formatMoney(inv.total)}
                  </span>
                </Link>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      <p className="text-xs text-muted dark:text-dark-muted">
        {customers?.length ?? 0} customer{(customers?.length ?? 0) === 1 ? "" : "s"}{" "}
        on record.
      </p>
    </div>
  );
}
