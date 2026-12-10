"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { Download, History, TriangleAlert } from "lucide-react";
import PageHeader from "@/components/ui/page-header";
import { Button, buttonVariants } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import DataTable, { type DataTableColumn } from "@/components/ui/data-table";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select";
import Combobox, { type ComboboxOption } from "@/components/ui/combobox";
import DateRangePicker from "@/components/ui/date-range-picker";
import type { DateRange } from "@/components/ui/calendar";
import { usePermissions } from "@/features/permissions/use-permissions";
import { useStockTransactionsList, type StockTransaction } from "@/features/stock/hooks";
import { useSubscriptionMeControllerMe } from "@/api/generated/subscription/subscription";
import { customInstance } from "@/api/axios-instance";
import { publishApiError } from "@/lib/api-error-bus";
import { buildCsv, downloadCsv } from "@/utils/csv";
import { todayISO } from "@/utils/format";
import { cn } from "cn";
import type { SubscriptionMe } from "@/api/manual-types";

const TXN_LABEL: Record<string, string> = {
  STOCK_IN: "Stock in",
  STOCK_OUT: "Stock out",
  SALE: "Sale",
  RETURN: "Return",
  ADJUSTMENT: "Adjustment",
};

const TXN_VARIANT: Record<string, "success" | "destructive" | "outline" | "warning"> = {
  STOCK_IN: "success",
  STOCK_OUT: "destructive",
  SALE: "outline",
  RETURN: "warning",
  ADJUSTMENT: "outline",
};

export default function StockMovementsPage() {
  const { businessId } = useParams<{ businessId: string }>();
  const { can } = usePermissions(businessId);

  const [product, setProduct] = useState<ComboboxOption | null>(null);
  const [type, setType] = useState<string>("all");
  const [range, setRange] = useState<DateRange>({ from: null, to: null });
  const [page, setPage] = useState(1);
  const pageSize = 25;

  const params = {
    productId: product?.value,
    type: type === "all" ? undefined : (type as StockTransaction["type"]),
    from: range.from?.toISOString(),
    to: range.to?.toISOString(),
  };

  const { data, isLoading, isError, refetch } = useStockTransactionsList(businessId, {
    ...params,
    page,
    limit: pageSize,
  });
  const { data: summaryData } = useStockTransactionsList(businessId, { ...params, limit: 1000 });

  async function loadProducts(search: string): Promise<ComboboxOption[]> {
    const res = await customInstance<{ data: { id: string; name: string; sku: string }[] }>({
      url: `/businesses/${businessId}/products`,
      method: "GET",
      params: { search, limit: 10 },
    });
    return res.data.map((p) => ({ value: p.id, label: `${p.name} (${p.sku})` }));
  }

  const { data: subscriptionData } = useSubscriptionMeControllerMe();
  const subscription = subscriptionData as unknown as SubscriptionMe | undefined;
  const canExport = subscription?.features.export_enabled ?? false;

  const summaryItems = summaryData?.data ?? [];

  function handleExport() {
    if (!canExport) {
      publishApiError({ code: "FEATURE_NOT_IN_PLAN", feature: "CSV export", planExpired: false });
      return;
    }
    const csv = buildCsv(summaryItems, [
      { header: "Date", value: (t) => new Date(t.createdAt).toISOString() },
      { header: "Product", value: (t) => t.productName },
      { header: "Type", value: (t) => TXN_LABEL[t.type] ?? t.type },
      { header: "Quantity", value: (t) => t.quantity },
      { header: "Previous stock", value: (t) => t.prevStock },
      { header: "New stock", value: (t) => t.newStock },
      { header: "Reason", value: (t) => t.reason },
      { header: "Performed by", value: (t) => t.performedBy },
    ]);
    downloadCsv(`stock-movements-${todayISO()}.csv`, csv);
  }
  const stockedIn = summaryItems.filter((t) => t.quantity > 0).reduce((s, t) => s + t.quantity, 0);
  const stockedOut = summaryItems.filter((t) => t.quantity < 0).reduce((s, t) => s + Math.abs(t.quantity), 0);
  const net = stockedIn - stockedOut;

  const columns: DataTableColumn<StockTransaction>[] = [
    {
      key: "createdAt",
      header: "Date",
      hideable: false,
      cell: (t) => new Date(t.createdAt).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }),
    },
    {
      key: "productName",
      header: "Product",
      cell: (t) => t.productName,
    },
    {
      key: "type",
      header: "Type",
      cell: (t) => <Badge variant={TXN_VARIANT[t.type] ?? "outline"}>{TXN_LABEL[t.type] ?? t.type}</Badge>,
    },
    {
      key: "quantity",
      header: "Quantity",
      cell: (t) => (
        <span className={t.quantity >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-red-500 dark:text-red-400"}>
          {t.quantity >= 0 ? "+" : ""}{t.quantity}
        </span>
      ),
    },
    {
      key: "change",
      header: "Change",
      cell: (t) => `${t.prevStock} → ${t.newStock}`,
    },
    {
      key: "reason",
      header: "Reason",
      cell: (t) => t.reason || "—",
    },
    {
      key: "performedBy",
      header: "By",
      cell: (t) => t.performedBy,
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Stock movements" description="Every stock-in, stock-out, sale, return, and adjustment.">
        {can("stock", "view") && (
          <Button variant="outline" onClick={handleExport}>
            <Download size={16} />
            Export
          </Button>
        )}
      </PageHeader>

      <div className="flex w-fit gap-1 rounded-lg border border-border p-1 dark:border-dark-border">
        <span className={cn(buttonVariants({ size: "sm", variant: "secondary" }), "pointer-events-none")}>
          <History size={14} />
          All movements
        </span>
        <Link href={`/dashboard/b/${businessId}/stock/low-stock`} className={buttonVariants({ size: "sm", variant: "ghost" })}>
          <TriangleAlert size={14} />
          Low &amp; out of stock
        </Link>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card><CardContent className="flex flex-col gap-1">
          <p className="text-xs text-muted-foreground dark:text-dark-muted">Stocked in</p>
          <p className="text-xl font-semibold text-emerald-600 dark:text-emerald-400">+{stockedIn}</p>
        </CardContent></Card>
        <Card><CardContent className="flex flex-col gap-1">
          <p className="text-xs text-muted-foreground dark:text-dark-muted">Stocked out</p>
          <p className="text-xl font-semibold text-red-500 dark:text-red-400">-{stockedOut}</p>
        </CardContent></Card>
        <Card><CardContent className="flex flex-col gap-1">
          <p className="text-xs text-muted-foreground dark:text-dark-muted">Net change</p>
          <p className="text-xl font-semibold">{net >= 0 ? "+" : ""}{net}</p>
        </CardContent></Card>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="w-64">
          <label htmlFor="stock-filter-product" className="sr-only">
            Filter by product
          </label>
          <Combobox id="stock-filter-product" value={product} onChange={setProduct} loadOptions={loadProducts} placeholder="Filter by product…" />
        </div>
        <Select value={type} onValueChange={(v) => { setType(v); setPage(1); }}>
          <SelectTrigger className="w-40"><SelectValue placeholder="All types" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All types</SelectItem>
            <SelectItem value="STOCK_IN">Stock in</SelectItem>
            <SelectItem value="STOCK_OUT">Stock out</SelectItem>
            <SelectItem value="SALE">Sale</SelectItem>
            <SelectItem value="RETURN">Return</SelectItem>
            <SelectItem value="ADJUSTMENT">Adjustment</SelectItem>
          </SelectContent>
        </Select>
        <DateRangePicker value={range} onChange={setRange} />
      </div>

      <DataTable
        columns={columns}
        data={data?.data ?? []}
        getRowId={(t) => t.id}
        page={page}
        pageSize={pageSize}
        total={data?.meta.total ?? 0}
        onPageChange={setPage}
        isLoading={isLoading}
        isError={isError}
        onRetry={() => refetch()}
        emptyIcon={History}
        emptyTitle="No stock movements found"
        emptyDescription="Try changing your filters, or record a stock-in/stock-out from a product's page."
        renderCard={(t) => (
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <p className="font-medium text-charcoal dark:text-dark-text">{t.productName}</p>
              <Badge variant={TXN_VARIANT[t.type] ?? "outline"}>{TXN_LABEL[t.type] ?? t.type}</Badge>
            </div>
            <p className="text-xs text-muted-foreground dark:text-dark-muted">{t.reason} · {t.performedBy}</p>
            <div className="flex items-center justify-between text-sm">
              <span className={t.quantity >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-red-500 dark:text-red-400"}>
                {t.quantity >= 0 ? "+" : ""}{t.quantity}
              </span>
              <span className="text-muted-foreground dark:text-dark-muted">{t.prevStock} → {t.newStock}</span>
            </div>
          </div>
        )}
      />
    </div>
  );
}
