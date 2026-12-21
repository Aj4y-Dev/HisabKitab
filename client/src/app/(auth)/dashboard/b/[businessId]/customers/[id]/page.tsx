"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  BookText,
  FileText,
  MessageCircle,
  Pencil,
  Phone,
  PlusCircle,
  Printer,
  Wallet,
} from "lucide-react";
import PageHeader from "@/components/ui/page-header";
import { usePageTitle } from "@/lib/use-page-title";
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
import { useCustomer, useUpdateCustomer, useInvalidateCustomers } from "@/features/customers/hooks";
import { useKhataLedger } from "@/features/khata/hooks";
import { RecordPaymentDialog, RefundDialog, AdjustmentDialog } from "@/features/khata/components/khata-dialogs";
import CustomerForm from "@/features/customers/components/customer-form";
import { formatMoney } from "@/utils/format";
import { adToBs } from "@/utils/nepali-date";

const TYPE_LABEL: Record<string, string> = {
  CREDIT_SALE: "Credit sale",
  PAYMENT: "Payment received",
  REFUND: "Refund",
  ADJUSTMENT: "Adjustment",
};

function LedgerDate({ iso }: { iso: string }) {
  const date = new Date(iso);
  return (
    <div>
      <p className="tabular-nums">{date.toLocaleDateString("en-US", { day: "numeric", month: "short", year: "numeric" })}</p>
      <p className="text-xs text-muted-foreground dark:text-dark-muted">{adToBs(date).format("YYYY MMM D")}</p>
    </div>
  );
}

export default function CustomerDetailPage() {
  const { businessId, id } = useParams<{ businessId: string; id: string }>();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { toast } = useToast();
  const { can } = usePermissions(businessId);

  const { data: customer, isLoading, isError, refetch } = useCustomer(businessId, id);
  usePageTitle(customer?.name);
  const updateCustomer = useUpdateCustomer(businessId);
  const invalidateCustomers = useInvalidateCustomers(businessId);

  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [range, setRange] = useState<DateRange>({ from: null, to: null });
  const [page, setPage] = useState(1);
  const pageSize = 20;

  const { data: ledger, isLoading: ledgerLoading } = useKhataLedger(businessId, id, {
    page,
    limit: pageSize,
    type: typeFilter === "all" ? undefined : (typeFilter as "CREDIT_SALE" | "PAYMENT" | "REFUND" | "ADJUSTMENT"),
    from: range.from?.toISOString(),
    to: range.to?.toISOString(),
  });

  const [dialog, setDialog] = useState<"payment" | "refund" | "adjustment" | "edit" | null>(null);

  useEffect(() => {
    const action = searchParams.get("action");
    if (action === "payment" || action === "edit") {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setDialog(action);
    }
  }, [searchParams]);

  const canEdit = can("customers", "edit");
  const canAdjust = can("khata", "adjust");

  if (isLoading) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Customer" description="Loading…" />
        <DetailSkeleton />
      </div>
    );
  }

  if (isError || !customer) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Customer" description="Couldn't load this customer." />
        <ErrorState onRetry={() => refetch()} />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <Link
        href={`/dashboard/b/${businessId}/customers`}
        className="inline-flex w-fit items-center gap-1.5 text-sm text-muted-foreground hover:text-steel-blue dark:text-dark-muted dark:hover:text-sky-accent"
      >
        <ArrowLeft size={14} />
        Back to customers
      </Link>

      <PageHeader
        title={customer.name}
        description={customer.phone ? `+977 ${customer.phone.replace(/^\+977-?/, "")}` : "No phone on file"}
      >
        <div className="flex flex-wrap items-center gap-2">
          {customer.phone && (
            <a href={`tel:${customer.phone}`} className={buttonVariants({ size: "sm", variant: "outline" })}>
              <Phone size={14} />
              Call
            </a>
          )}
          <SuspendedGuard>
            <Button size="sm" variant="outline" onClick={() => setDialog("payment")}>
              <Wallet size={14} />
              Record payment
            </Button>
          </SuspendedGuard>
          <SuspendedGuard>
            <Link href={`/dashboard/b/${businessId}/invoices/new?customerId=${id}`} className={buttonVariants({ size: "sm" })}>
              <PlusCircle size={14} />
              New sale
            </Link>
          </SuspendedGuard>
          <SuspendedGuard>
            <Button
              size="sm"
              variant="outline"
              onClick={() => toast({ title: "Not wired up yet", description: "Sending reminders is a placeholder for now — see docs/backend-gaps.md.", variant: "info" })}
            >
              <MessageCircle size={14} />
              Send reminder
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

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader><CardTitle className="text-xs font-medium text-muted-foreground dark:text-dark-muted">Total purchases</CardTitle></CardHeader>
          <CardContent className="text-xl font-semibold">{formatMoney(customer.totalPurchases)}</CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-xs font-medium text-muted-foreground dark:text-dark-muted">Total credit given</CardTitle></CardHeader>
          <CardContent className="text-xl font-semibold">{formatMoney(customer.totalCredit)}</CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-xs font-medium text-muted-foreground dark:text-dark-muted">Total paid</CardTitle></CardHeader>
          <CardContent className="text-xl font-semibold">{formatMoney(customer.totalPayments)}</CardContent>
        </Card>
        <Card className="border-l-4 border-l-red-400">
          <CardHeader><CardTitle className="text-xs font-medium text-muted-foreground dark:text-dark-muted">Outstanding</CardTitle></CardHeader>
          <CardContent className="text-xl font-semibold text-red-600 dark:text-red-400">{formatMoney(customer.outstanding)}</CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-3">
            <CardTitle className="flex items-center gap-2">
              <BookText size={16} />
              Khata ledger
            </CardTitle>
            <Link
              href={`/print/customers/${businessId}/${id}/statement?from=${range.from?.toISOString() ?? ""}&to=${range.to?.toISOString() ?? ""}`}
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
                <SelectItem value="CREDIT_SALE">Credit sale</SelectItem>
                <SelectItem value="PAYMENT">Payment received</SelectItem>
                <SelectItem value="REFUND">Refund</SelectItem>
                <SelectItem value="ADJUSTMENT">Adjustment</SelectItem>
              </SelectContent>
            </Select>
            <DateRangePicker value={range} onChange={(r) => { setRange(r); setPage(1); }} />
            {canAdjust && (
              <div className="ml-auto flex gap-2">
                <SuspendedGuard>
                  <Button size="sm" variant="outline" onClick={() => setDialog("refund")}>Refund</Button>
                </SuspendedGuard>
                <SuspendedGuard>
                  <Button size="sm" variant="outline" onClick={() => setDialog("adjustment")}>Adjustment</Button>
                </SuspendedGuard>
              </div>
            )}
          </div>

          {ledgerLoading ? (
            <p className="text-sm text-muted-foreground dark:text-dark-muted">Loading…</p>
          ) : !ledger?.data.length ? (
            <EmptyState icon={FileText} title="No khata entries" description="Credit sales, payments, refunds, and adjustments will show up here." />
          ) : (
            <div className="overflow-x-auto rounded-xl border border-border dark:border-dark-border">
              <table className="w-full min-w-[640px] text-sm">
                <thead>
                  <tr className="border-b border-border bg-pale-blue-grey/40 text-left text-xs font-semibold text-muted-foreground dark:border-dark-border dark:bg-dark-surface-2 dark:text-dark-muted">
                    <th className="px-4 py-2.5">Date</th>
                    <th className="px-4 py-2.5">Description</th>
                    <th className="px-4 py-2.5 text-right">Debit</th>
                    <th className="px-4 py-2.5 text-right">Credit</th>
                    <th className="px-4 py-2.5 text-right">Balance</th>
                  </tr>
                </thead>
                <tbody>
                  {ledger.openingBalance !== undefined && (
                    <tr className="border-b border-border bg-muted/30 italic text-muted-foreground dark:border-dark-border dark:text-dark-muted">
                      <td className="px-4 py-2" colSpan={4}>Opening balance</td>
                      <td className="px-4 py-2 text-right tabular-nums">{formatMoney(ledger.openingBalance)}</td>
                    </tr>
                  )}
                  {ledger.data.map((entry) => {
                    const isCreditSaleLink = entry.type === "CREDIT_SALE" && entry.referenceId;
                    const row = (
                      <>
                        <td className="px-4 py-3 align-top"><LedgerDate iso={entry.createdAt} /></td>
                        <td className="px-4 py-3 align-top">
                          <p className="font-medium text-charcoal dark:text-dark-text">{TYPE_LABEL[entry.type] ?? entry.type}</p>
                          <p className="text-xs text-muted-foreground dark:text-dark-muted">{entry.notes}</p>
                        </td>
                        <td className="px-4 py-3 text-right align-top tabular-nums">
                          {entry.amount > 0 ? formatMoney(entry.amount) : "—"}
                        </td>
                        <td className="px-4 py-3 text-right align-top tabular-nums">
                          {entry.amount < 0 ? formatMoney(-entry.amount) : "—"}
                        </td>
                        <td className="px-4 py-3 text-right align-top font-semibold tabular-nums">{formatMoney(entry.balanceAfter)}</td>
                      </>
                    );
                    return isCreditSaleLink ? (
                      <tr
                        key={entry.id}
                        className="cursor-pointer border-b border-border last:border-0 hover:bg-pale-blue-grey/30 dark:border-dark-border dark:hover:bg-dark-surface-2"
                        onClick={() => router.push(`/dashboard/b/${businessId}/invoices/${entry.referenceId}`)}
                      >
                        {row}
                      </tr>
                    ) : (
                      <tr key={entry.id} className="border-b border-border last:border-0 dark:border-dark-border">
                        {row}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {ledger && ledger.meta.total > pageSize && (
            <div className="flex items-center justify-between text-xs text-muted-foreground dark:text-dark-muted">
              <span>{(page - 1) * pageSize + 1}–{Math.min(page * pageSize, ledger.meta.total)} of {ledger.meta.total}</span>
              <div className="flex gap-2">
                <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Previous</Button>
                <Button size="sm" variant="outline" disabled={page * pageSize >= ledger.meta.total} onClick={() => setPage((p) => p + 1)}>Next</Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <RecordPaymentDialog
        businessId={businessId}
        customerId={id}
        customerName={customer.name}
        outstanding={customer.outstanding}
        open={dialog === "payment"}
        onOpenChange={(o) => !o && setDialog(null)}
        onSuccess={() => refetch()}
      />
      <RefundDialog
        businessId={businessId}
        customerId={id}
        customerName={customer.name}
        outstanding={customer.outstanding}
        open={dialog === "refund"}
        onOpenChange={(o) => !o && setDialog(null)}
        onSuccess={() => refetch()}
      />
      <AdjustmentDialog
        businessId={businessId}
        customerId={id}
        customerName={customer.name}
        outstanding={customer.outstanding}
        open={dialog === "adjustment"}
        onOpenChange={(o) => !o && setDialog(null)}
        onSuccess={() => refetch()}
      />

      <Dialog open={dialog === "edit"} onOpenChange={(o) => !o && setDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit customer</DialogTitle>
          </DialogHeader>
          <CustomerForm
            customer={customer}
            guardNavigation={false}
            isSubmitting={updateCustomer.isPending}
            onCancel={() => setDialog(null)}
            onSubmit={async (values) => {
              await updateCustomer.mutateAsync({ id, data: values });
              invalidateCustomers();
              refetch();
              toast({ title: "Customer updated", variant: "success" });
              setDialog(null);
            }}
          />
        </DialogContent>
      </Dialog>
    </div>
  );
}
