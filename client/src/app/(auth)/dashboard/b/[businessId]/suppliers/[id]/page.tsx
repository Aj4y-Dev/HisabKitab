"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  BookText,
  FileText,
  Pencil,
  Phone,
  PlusCircle,
  Printer,
  Wallet,
} from "lucide-react";
import PageHeader from "@/components/ui/page-header";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select";
import DateRangePicker from "@/components/ui/date-range-picker";
import type { DateRange } from "@/components/ui/calendar";
import DetailSkeleton from "@/components/ui/skeleton-detail";
import ErrorState from "@/components/ui/error-state";
import EmptyState from "@/components/ui/empty-state";
import SuspendedGuard from "@/components/ui/suspended-guard";
import { useToast } from "@/components/ui/toast";
import { usePermissions } from "@/features/permissions/use-permissions";
import { useSupplier, useUpdateSupplier, useSupplierLedger, useInvalidateSuppliers } from "@/features/suppliers/hooks";
import { SupplierPaymentDialog, SupplierAdjustmentDialog } from "@/features/suppliers/components/supplier-dialogs";
import SupplierForm from "@/features/suppliers/components/supplier-form";
import { formatMoney } from "@/utils/format";
import { adToBs } from "@/utils/nepali-date";

const TYPE_LABEL: Record<string, string> = {
  purchase: "Purchase",
  payment: "Payment made",
  adjustment: "Adjustment",
};

function LedgerDate({ iso }: { iso: string }) {
  const date = new Date(iso);
  return (
    <div>
      <p className="tabular-nums">{date.toLocaleDateString("en-US", { day: "numeric", month: "short", year: "numeric" })}</p>
      <p className="text-xs text-muted-foreground">{adToBs(date).format("YYYY MMM D")}</p>
    </div>
  );
}

export default function SupplierDetailPage() {
  const { businessId, id } = useParams<{ businessId: string; id: string }>();
  const { toast } = useToast();
  const { can } = usePermissions(businessId);

  const { data: supplier, isLoading, isError, refetch } = useSupplier(businessId, id);
  const updateSupplier = useUpdateSupplier(businessId);
  const invalidateSuppliers = useInvalidateSuppliers(businessId);

  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [range, setRange] = useState<DateRange>({ from: null, to: null });
  const [page, setPage] = useState(1);
  const pageSize = 20;

  const { data: ledger, isLoading: ledgerLoading } = useSupplierLedger(businessId, id, {
    page,
    limit: pageSize,
    type: typeFilter === "all" ? undefined : (typeFilter as "purchase" | "payment" | "adjustment"),
    from: range.from?.toISOString(),
    to: range.to?.toISOString(),
  });

  const [dialog, setDialog] = useState<"payment" | "adjustment" | "edit" | null>(null);

  const canEdit = can("suppliers", "edit");
  const canAdjust = can("suppliers", "adjust");

  if (isLoading) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Supplier" description="Loading…" />
        <DetailSkeleton />
      </div>
    );
  }

  if (isError || !supplier) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Supplier" description="Couldn't load this supplier." />
        <ErrorState onRetry={() => refetch()} />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <Link
        href={`/dashboard/b/${businessId}/suppliers`}
        className="inline-flex w-fit items-center gap-1.5 text-sm text-muted-foreground hover:text-steel-blue dark:hover:text-sky-accent"
      >
        <ArrowLeft size={14} />
        Back to suppliers
      </Link>

      <PageHeader
        title={supplier.name}
        description={supplier.company || (supplier.phone ? `+977 ${supplier.phone.replace(/^\+977-?/, "")}` : "No phone on file")}
      >
        <div className="flex flex-wrap items-center gap-2">
          {supplier.phone && (
            <a href={`tel:${supplier.phone}`} className={buttonVariants({ size: "sm", variant: "outline" })}>
              <Phone size={14} />
              Call
            </a>
          )}
          <SuspendedGuard>
            <Link href={`/dashboard/b/${businessId}/purchases/new?supplierId=${id}`} className={buttonVariants({ size: "sm" })}>
              <PlusCircle size={14} />
              New purchase
            </Link>
          </SuspendedGuard>
          <SuspendedGuard>
            <Button size="sm" variant="outline" onClick={() => setDialog("payment")}>
              <Wallet size={14} />
              Record payment
            </Button>
          </SuspendedGuard>
          {canEdit && (
            <SuspendedGuard>
              <Button size="sm" variant="outline" onClick={() => setDialog("edit")}>
                <Pencil size={14} />
                Edit
              </Button>
            </SuspendedGuard>
          )}
        </div>
      </PageHeader>

      <div className="grid gap-4 sm:grid-cols-2">
        <Card>
          <CardHeader><CardTitle className="text-xs font-medium text-muted-foreground">Status</CardTitle></CardHeader>
          <CardContent className="text-xl font-semibold">{supplier.status === "ACTIVE" ? "Active" : "Inactive"}</CardContent>
        </Card>
        <Card className="border-l-4 border-l-red-400">
          <CardHeader><CardTitle className="text-xs font-medium text-muted-foreground">Outstanding (you owe)</CardTitle></CardHeader>
          <CardContent className="text-xl font-semibold text-red-600 dark:text-red-400">{formatMoney(supplier.outstanding)}</CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-3">
            <CardTitle className="flex items-center gap-2">
              <BookText size={16} />
              Supplier ledger
            </CardTitle>
            <Link
              href={`/print/suppliers/${businessId}/${id}/statement?from=${range.from?.toISOString() ?? ""}&to=${range.to?.toISOString() ?? ""}`}
              target="_blank"
              className={buttonVariants({ size: "sm", variant: "outline" })}
            >
              <Printer size={14} />
              Print statement
            </Link>
          </div>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <Select value={typeFilter} onValueChange={(v) => { setTypeFilter(v); setPage(1); }}>
              <SelectTrigger className="w-44"><SelectValue placeholder="All types" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All types</SelectItem>
                <SelectItem value="purchase">Purchase</SelectItem>
                <SelectItem value="payment">Payment made</SelectItem>
                <SelectItem value="adjustment">Adjustment</SelectItem>
              </SelectContent>
            </Select>
            <DateRangePicker value={range} onChange={(r) => { setRange(r); setPage(1); }} />
            {canAdjust && (
              <div className="ml-auto">
                <SuspendedGuard>
                  <Button size="sm" variant="outline" onClick={() => setDialog("adjustment")}>Adjustment</Button>
                </SuspendedGuard>
              </div>
            )}
          </div>

          {ledgerLoading ? (
            <p className="text-sm text-muted-foreground">Loading…</p>
          ) : !ledger?.data.length ? (
            <EmptyState icon={FileText} title="No ledger entries" description="Purchases, payments, and adjustments will show up here." />
          ) : (
            <div className="overflow-x-auto rounded-xl border border-border dark:border-dark-border">
              <table className="w-full min-w-[640px] text-sm">
                <thead>
                  <tr className="border-b border-border bg-pale-blue-grey/40 text-left text-xs font-semibold text-muted-foreground dark:border-dark-border dark:bg-dark-surface-2">
                    <th className="px-4 py-2.5">Date</th>
                    <th className="px-4 py-2.5">Description</th>
                    <th className="px-4 py-2.5 text-right">Debit</th>
                    <th className="px-4 py-2.5 text-right">Credit</th>
                    <th className="px-4 py-2.5 text-right">Balance</th>
                  </tr>
                </thead>
                <tbody>
                  {ledger.openingBalance !== undefined && (
                    <tr className="border-b border-border bg-muted/30 italic text-muted-foreground dark:border-dark-border">
                      <td className="px-4 py-2" colSpan={4}>Opening balance</td>
                      <td className="px-4 py-2 text-right tabular-nums">{formatMoney(ledger.openingBalance)}</td>
                    </tr>
                  )}
                  {ledger.data.map((entry) => (
                    <tr key={entry.id} className="border-b border-border last:border-0 dark:border-dark-border">
                      <td className="px-4 py-3 align-top"><LedgerDate iso={entry.date} /></td>
                      <td className="px-4 py-3 align-top">
                        <p className="font-medium text-charcoal dark:text-dark-text">{TYPE_LABEL[entry.type] ?? entry.type}</p>
                        <p className="text-xs text-muted-foreground">{entry.reference}</p>
                      </td>
                      <td className="px-4 py-3 text-right align-top tabular-nums">{entry.debit > 0 ? formatMoney(entry.debit) : "—"}</td>
                      <td className="px-4 py-3 text-right align-top tabular-nums">{entry.credit > 0 ? formatMoney(entry.credit) : "—"}</td>
                      <td className="px-4 py-3 text-right align-top font-semibold tabular-nums">{formatMoney(entry.runningBalance)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {ledger && ledger.meta.total > pageSize && (
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>{(page - 1) * pageSize + 1}–{Math.min(page * pageSize, ledger.meta.total)} of {ledger.meta.total}</span>
              <div className="flex gap-2">
                <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Previous</Button>
                <Button size="sm" variant="outline" disabled={page * pageSize >= ledger.meta.total} onClick={() => setPage((p) => p + 1)}>Next</Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <SupplierPaymentDialog
        businessId={businessId}
        supplierId={id}
        supplierName={supplier.name}
        outstanding={supplier.outstanding}
        open={dialog === "payment"}
        onOpenChange={(o) => !o && setDialog(null)}
        onSuccess={() => refetch()}
      />
      <SupplierAdjustmentDialog
        businessId={businessId}
        supplierId={id}
        supplierName={supplier.name}
        outstanding={supplier.outstanding}
        open={dialog === "adjustment"}
        onOpenChange={(o) => !o && setDialog(null)}
        onSuccess={() => refetch()}
      />

      <Dialog open={dialog === "edit"} onOpenChange={(o) => !o && setDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit supplier</DialogTitle>
          </DialogHeader>
          <SupplierForm
            supplier={supplier}
            guardNavigation={false}
            isSubmitting={updateSupplier.isPending}
            onCancel={() => setDialog(null)}
            onSubmit={async (values) => {
              await updateSupplier.mutateAsync({ id, data: values });
              invalidateSuppliers();
              refetch();
              toast({ title: "Supplier updated", variant: "success" });
              setDialog(null);
            }}
          />
        </DialogContent>
      </Dialog>
    </div>
  );
}
