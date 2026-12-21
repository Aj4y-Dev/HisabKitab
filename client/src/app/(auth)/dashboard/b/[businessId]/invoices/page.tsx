"use client";

import { useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { FileText, PlusCircle } from "lucide-react";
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
import ConfirmDialog from "@/components/ui/confirm-dialog";
import SuspendedGuard from "@/components/ui/suspended-guard";
import { useToast } from "@/components/ui/toast";
import { usePermissions } from "@/features/permissions/use-permissions";
import { useInvoicesList, useUpdateInvoiceStatus, useInvalidateInvoices, type InvoiceRow } from "@/features/invoices/hooks";
import { getErrorMessage } from "@/api/errors";
import { formatMoney } from "@/utils/format";

const STATUS_LABEL: Record<string, string> = {
  DRAFT: "Draft",
  ISSUED: "Issued",
  PARTIALLY_PAID: "Partially paid",
  PAID: "Paid",
  CANCELLED: "Cancelled",
};
const STATUS_VARIANT: Record<string, "outline" | "success" | "warning" | "destructive"> = {
  DRAFT: "outline",
  ISSUED: "outline",
  PARTIALLY_PAID: "warning",
  PAID: "success",
  CANCELLED: "destructive",
};
const PAYMENT_METHOD_LABEL: Record<string, string> = {
  CASH: "Cash",
  CREDIT: "Credit",
  BANK_TRANSFER: "Bank transfer",
  CARD: "Card",
  ESEWA: "eSewa",
  KHALTI: "Khalti",
};

export default function InvoicesPage() {
  const { businessId } = useParams<{ businessId: string }>();
  const router = useRouter();
  const { toast } = useToast();
  const { can } = usePermissions(businessId);
  const invalidateInvoices = useInvalidateInvoices(businessId);
  const updateStatus = useUpdateInvoiceStatus(businessId);

  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [paymentMethod, setPaymentMethod] = useState("all");
  const [range, setRange] = useState<DateRange>({ from: null, to: null });
  const [page, setPage] = useState(1);
  const pageSize = 25;
  const [cancelTarget, setCancelTarget] = useState<InvoiceRow | null>(null);

  const { data, isLoading, isError, refetch } = useInvoicesList(businessId, {
    page,
    limit: pageSize,
    search: search || undefined,
    status: status === "all" ? undefined : (status as InvoiceRow["status"]),
    paymentMethod: paymentMethod === "all" ? undefined : (paymentMethod as InvoiceRow["paymentMethod"]),
    from: range.from?.toISOString(),
    to: range.to?.toISOString(),
  });

  const canCreate = can("invoices", "create");
  const canCancel = can("invoices", "cancel");

  async function handleCancel(invoice: InvoiceRow, reason: string) {
    try {
      await updateStatus.mutateAsync({ id: invoice.id, status: "CANCELLED", reason });
      invalidateInvoices();
      toast({ title: "Invoice cancelled", variant: "success" });
    } catch (err) {
      toast({ title: getErrorMessage(err, "Couldn't cancel invoice"), variant: "error" });
    }
  }

  const columns: DataTableColumn<InvoiceRow>[] = [
    {
      key: "invoiceNumber",
      header: "Invoice",
      hideable: false,
      cell: (inv) => (
        <Link href={`/dashboard/b/${businessId}/invoices/${inv.id}`} className="block hover:text-steel-blue dark:hover:text-sky-accent">
          <p className="font-medium text-charcoal dark:text-dark-text">{inv.invoiceNumber}</p>
          <p className="text-xs text-muted-foreground dark:text-dark-muted">
            {new Date(inv.createdAt).toLocaleDateString("en-US", { day: "numeric", month: "short", year: "numeric" })}
          </p>
        </Link>
      ),
    },
    {
      key: "customer",
      header: "Customer",
      cell: (inv) => inv.customer?.name ?? "Walk-in customer",
    },
    {
      key: "items",
      header: "Items",
      cell: (inv) => inv.items.length,
    },
    {
      key: "total",
      header: "Total",
      cell: (inv) => formatMoney(inv.total),
    },
    {
      key: "paid",
      header: "Paid",
      cell: (inv) => formatMoney(inv.amountPaid),
    },
    {
      key: "due",
      header: "Due",
      cell: (inv) => {
        const due = inv.total - inv.amountPaid;
        return due > 0 ? <span className="font-semibold text-red-700 dark:text-red-400">{formatMoney(due)}</span> : formatMoney(0);
      },
    },
    {
      key: "status",
      header: "Status",
      cell: (inv) => <Badge variant={STATUS_VARIANT[inv.status] ?? "outline"}>{STATUS_LABEL[inv.status] ?? inv.status}</Badge>,
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Invoices" description="Every sale — draft, issued, and settled.">
        {canCreate && (
          <SuspendedGuard>
            <Link href={`/dashboard/b/${businessId}/invoices/new`} className={buttonVariants()}>
              <PlusCircle size={16} />
              New sale
            </Link>
          </SuspendedGuard>
        )}
      </PageHeader>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card><CardContent className="flex flex-col gap-1">
          <p className="text-xs text-muted-foreground dark:text-dark-muted">Total sales</p>
          <p className="text-xl font-semibold">{formatMoney(data?.summary?.totalSales ?? 0)}</p>
        </CardContent></Card>
        <Card><CardContent className="flex flex-col gap-1">
          <p className="text-xs text-muted-foreground dark:text-dark-muted">Collected</p>
          <p className="text-xl font-semibold text-emerald-800 dark:text-emerald-400">{formatMoney(data?.summary?.collected ?? 0)}</p>
        </CardContent></Card>
        <Card><CardContent className="flex flex-col gap-1">
          <p className="text-xs text-muted-foreground dark:text-dark-muted">Due</p>
          <p className="text-xl font-semibold text-red-700 dark:text-red-400">{formatMoney(data?.summary?.due ?? 0)}</p>
        </CardContent></Card>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <SearchInput value={search} onChange={(v) => { setSearch(v); setPage(1); }} placeholder="Search invoice # or customer..." />
        <Select value={status} onValueChange={(v) => { setStatus(v); setPage(1); }}>
          <SelectTrigger aria-label="Filter by status" className="w-40"><SelectValue placeholder="All status" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All status</SelectItem>
            <SelectItem value="DRAFT">Draft</SelectItem>
            <SelectItem value="ISSUED">Issued</SelectItem>
            <SelectItem value="PARTIALLY_PAID">Partially paid</SelectItem>
            <SelectItem value="PAID">Paid</SelectItem>
            <SelectItem value="CANCELLED">Cancelled</SelectItem>
          </SelectContent>
        </Select>
        <Select value={paymentMethod} onValueChange={(v) => { setPaymentMethod(v); setPage(1); }}>
          <SelectTrigger aria-label="Filter by payment method" className="w-40"><SelectValue placeholder="All methods" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All methods</SelectItem>
            {Object.entries(PAYMENT_METHOD_LABEL).map(([k, label]) => (
              <SelectItem key={k} value={k}>{label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <DateRangePicker value={range} onChange={(r) => { setRange(r); setPage(1); }} />
      </div>

      <DataTable
        columns={columns}
        data={data?.data ?? []}
        getRowId={(inv) => inv.id}
        page={page}
        pageSize={pageSize}
        total={data?.meta?.total ?? 0}
        onPageChange={setPage}
        rowActions={(inv) => [
          { label: "View", onClick: () => router.push(`/dashboard/b/${businessId}/invoices/${inv.id}`) },
          { label: "Print A4", onClick: () => window.open(`/print/invoices/${businessId}/${inv.id}/a4`, "_blank") },
          { label: "Print receipt", onClick: () => window.open(`/print/invoices/${businessId}/${inv.id}/receipt`, "_blank") },
          ...(inv.status === "ISSUED" || inv.status === "PARTIALLY_PAID"
            ? [{ label: "Record payment", onClick: () => router.push(`/dashboard/b/${businessId}/invoices/${inv.id}?action=payment`) }]
            : []),
          ...(canCancel && inv.status !== "CANCELLED" && inv.status !== "DRAFT"
            ? [{ label: "Cancel", destructive: true, onClick: () => setCancelTarget(inv) }]
            : []),
        ]}
        isLoading={isLoading}
        isError={isError}
        onRetry={() => refetch()}
        emptyIcon={FileText}
        emptyTitle="No invoices found"
        emptyDescription={search || status !== "all" ? "Try changing your filters." : "Ring up your first sale to see it here."}
        renderCard={(inv) => (
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <p className="font-medium text-charcoal dark:text-dark-text">{inv.invoiceNumber}</p>
              <Badge variant={STATUS_VARIANT[inv.status] ?? "outline"}>{STATUS_LABEL[inv.status] ?? inv.status}</Badge>
            </div>
            <p className="text-xs text-muted-foreground dark:text-dark-muted">{inv.customer?.name ?? "Walk-in customer"}</p>
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground dark:text-dark-muted">{inv.items.length} items</span>
              <span className="font-semibold">{formatMoney(inv.total)}</span>
            </div>
          </div>
        )}
      />

      <ConfirmDialog
        open={!!cancelTarget}
        onClose={() => setCancelTarget(null)}
        onConfirm={() => cancelTarget && handleCancel(cancelTarget, "Cancelled from invoices list")}
        title={`Cancel ${cancelTarget?.invoiceNumber}?`}
        message="Stock for every line will be returned and any khata balance from this sale reversed. This can't be undone."
      />
    </div>
  );
}
