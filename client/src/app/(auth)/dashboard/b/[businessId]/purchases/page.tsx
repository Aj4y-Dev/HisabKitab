"use client";

import { useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { PackageSearch, PlusCircle } from "lucide-react";
import PageHeader from "@/components/ui/page-header";
import { buttonVariants } from "@/components/ui/button";
import SearchInput from "@/components/ui/search-input";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import DataTable, { type DataTableColumn } from "@/components/ui/data-table";
import DateRangePicker from "@/components/ui/date-range-picker";
import type { DateRange } from "@/components/ui/calendar";
import SuspendedGuard from "@/components/ui/suspended-guard";
import NoViewAccess from "@/components/ui/no-view-access";
import { usePermissions } from "@/features/permissions/use-permissions";
import { useSuppliersList } from "@/features/suppliers/hooks";
import { usePurchasesList, type PurchaseRow } from "@/features/purchases/hooks";
import { formatMoney } from "@/utils/format";

const STATUS_LABEL: Record<string, string> = {
  ORDERED: "Ordered",
  RECEIVED: "Received",
  CANCELLED: "Cancelled",
};
const STATUS_VARIANT: Record<string, "outline" | "success" | "destructive"> = {
  ORDERED: "outline",
  RECEIVED: "success",
  CANCELLED: "destructive",
};
const PAYMENT_VARIANT: Record<string, "outline" | "warning" | "success"> = {
  UNPAID: "outline",
  PARTIAL: "warning",
  PAID: "success",
};
const PAYMENT_LABEL: Record<string, string> = {
  UNPAID: "Unpaid",
  PARTIAL: "Partial",
  PAID: "Paid",
};

export default function PurchasesPage() {
  const { businessId } = useParams<{ businessId: string }>();
  const router = useRouter();
  const { can, effective } = usePermissions(businessId);
  const canCreate = can("purchases", "create");
  const canView = !effective || can("purchases", "view");

  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [paymentStatus, setPaymentStatus] = useState("all");
  const [supplierId, setSupplierId] = useState("all");
  const [range, setRange] = useState<DateRange>({ from: null, to: null });
  const [page, setPage] = useState(1);
  const pageSize = 25;

  const { data: suppliers } = useSuppliersList(businessId, { page: 1, limit: 100 });
  const { data, isLoading, isError, refetch } = usePurchasesList(businessId, {
    page,
    limit: pageSize,
    search: search || undefined,
    status: status === "all" ? undefined : (status as PurchaseRow["status"]),
    paymentStatus: paymentStatus === "all" ? undefined : (paymentStatus as PurchaseRow["paymentStatus"]),
    supplierId: supplierId === "all" ? undefined : supplierId,
    from: range.from?.toISOString(),
    to: range.to?.toISOString(),
  });

  const columns: DataTableColumn<PurchaseRow>[] = [
    {
      key: "purchaseNumber",
      header: "Purchase",
      hideable: false,
      cell: (p) => (
        <Link href={`/dashboard/b/${businessId}/purchases/${p.id}`} className="block hover:text-steel-blue dark:hover:text-sky-accent">
          <p className="font-medium text-charcoal dark:text-dark-text">{p.purchaseNumber}</p>
          <p className="text-xs text-muted-foreground">
            {new Date(p.createdAt).toLocaleDateString("en-US", { day: "numeric", month: "short", year: "numeric" })}
          </p>
        </Link>
      ),
    },
    { key: "supplier", header: "Supplier", cell: (p) => p.supplier.name },
    { key: "items", header: "Items", cell: (p) => p.items.length },
    { key: "total", header: "Total", cell: (p) => formatMoney(p.total) },
    { key: "paid", header: "Paid", cell: (p) => formatMoney(p.amountPaid) },
    {
      key: "due",
      header: "Due",
      cell: (p) => {
        const due = p.total - p.amountPaid;
        return due > 0 ? <span className="font-semibold text-red-600 dark:text-red-400">{formatMoney(due)}</span> : formatMoney(0);
      },
    },
    {
      key: "status",
      header: "Status",
      cell: (p) => <Badge variant={STATUS_VARIANT[p.status] ?? "outline"}>{STATUS_LABEL[p.status] ?? p.status}</Badge>,
    },
    {
      key: "paymentStatus",
      header: "Payment",
      cell: (p) => <Badge variant={PAYMENT_VARIANT[p.paymentStatus] ?? "outline"}>{PAYMENT_LABEL[p.paymentStatus] ?? p.paymentStatus}</Badge>,
    },
  ];

  if (!canView) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Purchases" description="Every order placed with your suppliers." />
        <NoViewAccess resource="purchases" />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Purchases" description="Every order placed with your suppliers.">
        {canCreate && (
          <SuspendedGuard>
            <Link href={`/dashboard/b/${businessId}/purchases/new`} className={buttonVariants()}>
              <PlusCircle size={16} />
              New purchase
            </Link>
          </SuspendedGuard>
        )}
      </PageHeader>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card><CardContent className="flex flex-col gap-1">
          <p className="text-xs text-muted-foreground">Total purchases</p>
          <p className="text-xl font-semibold">{formatMoney(data?.summary.totalPurchases ?? 0)}</p>
        </CardContent></Card>
        <Card><CardContent className="flex flex-col gap-1">
          <p className="text-xs text-muted-foreground">Paid</p>
          <p className="text-xl font-semibold text-emerald-600 dark:text-emerald-400">{formatMoney(data?.summary.totalPaid ?? 0)}</p>
        </CardContent></Card>
        <Card><CardContent className="flex flex-col gap-1">
          <p className="text-xs text-muted-foreground">Due</p>
          <p className="text-xl font-semibold text-red-600 dark:text-red-400">{formatMoney(data?.summary.totalDue ?? 0)}</p>
        </CardContent></Card>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <SearchInput value={search} onChange={(v) => { setSearch(v); setPage(1); }} placeholder="Search purchase # or supplier..." />
        <Select value={status} onValueChange={(v) => { setStatus(v); setPage(1); }}>
          <SelectTrigger className="w-36"><SelectValue placeholder="All status" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All status</SelectItem>
            <SelectItem value="ORDERED">Ordered</SelectItem>
            <SelectItem value="RECEIVED">Received</SelectItem>
            <SelectItem value="CANCELLED">Cancelled</SelectItem>
          </SelectContent>
        </Select>
        <Select value={paymentStatus} onValueChange={(v) => { setPaymentStatus(v); setPage(1); }}>
          <SelectTrigger className="w-36"><SelectValue placeholder="All payments" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All payments</SelectItem>
            <SelectItem value="UNPAID">Unpaid</SelectItem>
            <SelectItem value="PARTIAL">Partial</SelectItem>
            <SelectItem value="PAID">Paid</SelectItem>
          </SelectContent>
        </Select>
        <Select value={supplierId} onValueChange={(v) => { setSupplierId(v); setPage(1); }}>
          <SelectTrigger className="w-44"><SelectValue placeholder="All suppliers" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All suppliers</SelectItem>
            {(suppliers?.data ?? []).map((s) => (
              <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <DateRangePicker value={range} onChange={(r) => { setRange(r); setPage(1); }} />
      </div>

      <DataTable
        columns={columns}
        data={data?.data ?? []}
        getRowId={(p) => p.id}
        page={page}
        pageSize={pageSize}
        total={data?.meta.total ?? 0}
        onPageChange={setPage}
        rowActions={(p) => [
          { label: "View", onClick: () => router.push(`/dashboard/b/${businessId}/purchases/${p.id}`) },
        ]}
        isLoading={isLoading}
        isError={isError}
        onRetry={() => refetch()}
        emptyIcon={PackageSearch}
        emptyTitle="No purchases found"
        emptyDescription={search || status !== "all" ? "Try changing your filters." : "Place your first purchase order to see it here."}
        renderCard={(p) => (
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <p className="font-medium text-charcoal dark:text-dark-text">{p.purchaseNumber}</p>
              <Badge variant={STATUS_VARIANT[p.status] ?? "outline"}>{STATUS_LABEL[p.status] ?? p.status}</Badge>
            </div>
            <p className="text-xs text-muted-foreground">{p.supplier.name}</p>
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground">{p.items.length} items</span>
              <span className="font-semibold">{formatMoney(p.total)}</span>
            </div>
          </div>
        )}
      />
    </div>
  );
}
