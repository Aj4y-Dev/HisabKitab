"use client";

import { useEffect, useState } from "react";
import { useParams, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  Ban,
  CheckCircle2,
  CircleDot,
  FileCheck,
  Printer,
  Wallet,
  XCircle,
} from "lucide-react";
import PageHeader from "@/components/ui/page-header";
import { Button, buttonVariants } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import DetailSkeleton from "@/components/ui/skeleton-detail";
import ErrorState from "@/components/ui/error-state";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import SuspendedGuard from "@/components/ui/suspended-guard";
import { useToast } from "@/components/ui/toast";
import { usePermissions } from "@/features/permissions/use-permissions";
import { useInvoice, useUpdateInvoiceStatus, useInvalidateInvoices } from "@/features/invoices/hooks";
import { useKhataLedger } from "@/features/khata/hooks";
import { RecordPaymentDialog } from "@/features/khata/components/khata-dialogs";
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

export default function InvoiceDetailPage() {
  const { businessId, id } = useParams<{ businessId: string; id: string }>();
  const searchParams = useSearchParams();
  const { toast } = useToast();
  const { can } = usePermissions(businessId);

  const { data: invoice, isLoading, isError, refetch } = useInvoice(businessId, id);
  const updateStatus = useUpdateInvoiceStatus(businessId);
  const invalidateInvoices = useInvalidateInvoices(businessId);
  const { data: ledger } = useKhataLedger(businessId, invoice?.customerId ?? "", { limit: 100 });

  const [paymentOpen, setPaymentOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState("");

  useEffect(() => {
    if (searchParams.get("action") === "payment") {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setPaymentOpen(true);
    }
  }, [searchParams]);

  const canIssue = can("invoices", "edit");
  const canCancel = can("invoices", "cancel");

  async function handleIssue() {
    try {
      await updateStatus.mutateAsync({ id, status: "ISSUED" });
      invalidateInvoices();
      refetch();
      toast({ title: "Invoice issued", variant: "success" });
    } catch (err) {
      toast({ title: getErrorMessage(err, "Couldn't issue invoice"), variant: "error" });
    }
  }

  async function handleCancel() {
    try {
      await updateStatus.mutateAsync({ id, status: "CANCELLED", reason: cancelReason });
      invalidateInvoices();
      refetch();
      toast({ title: "Invoice cancelled", variant: "success" });
      setCancelOpen(false);
      setCancelReason("");
    } catch (err) {
      toast({ title: getErrorMessage(err, "Couldn't cancel invoice"), variant: "error" });
    }
  }

  if (isLoading) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Invoice" description="Loading…" />
        <DetailSkeleton />
      </div>
    );
  }

  if (isError || !invoice) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Invoice" description="Couldn't load this invoice." />
        <ErrorState onRetry={() => refetch()} />
      </div>
    );
  }

  const due = invoice.total - invoice.amountPaid;
  const payments = (ledger?.data ?? []).filter((e) => e.referenceId === invoice.id && e.type === "PAYMENT");

  const neutralIcon = "text-steel-blue dark:text-sky-accent";
  const timeline = [
    { icon: CircleDot, label: "Created", at: invoice.createdAt, by: invoice.createdBy, color: neutralIcon },
    ...(invoice.status !== "DRAFT" ? [{ icon: FileCheck, label: "Issued", at: invoice.createdAt, by: invoice.createdBy, color: neutralIcon }] : []),
    ...payments.map((p) => ({ icon: Wallet, label: `Payment received — ${formatMoney(-p.amount)}`, at: p.createdAt, by: "", color: "text-emerald-600 dark:text-emerald-400" })),
    ...(invoice.status === "CANCELLED" ? [{ icon: XCircle, label: "Cancelled", at: invoice.createdAt, by: "", color: "text-red-600 dark:text-red-400" }] : []),
    ...(invoice.status === "PAID" ? [{ icon: CheckCircle2, label: "Fully paid", at: invoice.createdAt, by: "", color: "text-emerald-600 dark:text-emerald-400" }] : []),
  ];

  return (
    <div className="flex flex-col gap-6">
      <Link
        href={`/dashboard/b/${businessId}/invoices`}
        className="inline-flex w-fit items-center gap-1.5 text-sm text-muted-foreground hover:text-steel-blue dark:text-dark-muted dark:hover:text-sky-accent"
      >
        <ArrowLeft size={14} />
        Back to invoices
      </Link>

      <PageHeader
        title={invoice.invoiceNumber}
        description={`${new Date(invoice.createdAt).toLocaleDateString("en-US", { day: "numeric", month: "short", year: "numeric" })} · ${invoice.customer ? invoice.customer.name : "Walk-in customer"}`}
      >
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={STATUS_VARIANT[invoice.status] ?? "outline"}>{STATUS_LABEL[invoice.status] ?? invoice.status}</Badge>
          <a href={`/print/invoices/${businessId}/${id}/a4`} target="_blank" rel="noreferrer" className={buttonVariants({ size: "sm", variant: "outline" })}>
            <Printer size={14} />
            Print A4
          </a>
          <a href={`/print/invoices/${businessId}/${id}/receipt`} target="_blank" rel="noreferrer" className={buttonVariants({ size: "sm", variant: "outline" })}>
            <Printer size={14} />
            Print receipt
          </a>
          {canIssue && invoice.status === "DRAFT" && (
            <SuspendedGuard>
              <Button size="sm" onClick={handleIssue} loading={updateStatus.isPending}>
                <FileCheck size={14} />
                Issue
              </Button>
            </SuspendedGuard>
          )}
          {(invoice.status === "ISSUED" || invoice.status === "PARTIALLY_PAID") && invoice.customer && (
            <SuspendedGuard>
              <Button size="sm" variant="outline" onClick={() => setPaymentOpen(true)}>
                <Wallet size={14} />
                Record payment
              </Button>
            </SuspendedGuard>
          )}
          {canCancel && invoice.status !== "CANCELLED" && invoice.status !== "DRAFT" && (
            <SuspendedGuard>
              <Button size="sm" variant="destructive" onClick={() => setCancelOpen(true)}>
                <Ban size={14} />
                Cancel
              </Button>
            </SuspendedGuard>
          )}
        </div>
      </PageHeader>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader><CardTitle className="text-xs font-medium text-muted-foreground dark:text-dark-muted">Total</CardTitle></CardHeader>
          <CardContent className="text-xl font-semibold">{formatMoney(invoice.total)}</CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-xs font-medium text-muted-foreground dark:text-dark-muted">Paid</CardTitle></CardHeader>
          <CardContent className="text-xl font-semibold text-emerald-600 dark:text-emerald-400">{formatMoney(invoice.amountPaid)}</CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-xs font-medium text-muted-foreground dark:text-dark-muted">Due</CardTitle></CardHeader>
          <CardContent className={`text-xl font-semibold ${due > 0 ? "text-red-600 dark:text-red-400" : ""}`}>{formatMoney(Math.max(0, due))}</CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-xs font-medium text-muted-foreground dark:text-dark-muted">Payment method</CardTitle></CardHeader>
          <CardContent className="text-xl font-semibold">{PAYMENT_METHOD_LABEL[invoice.paymentMethod] ?? invoice.paymentMethod}</CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader><CardTitle>Line items</CardTitle></CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[480px] text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-xs text-muted-foreground dark:border-dark-border dark:text-dark-muted">
                    <th className="py-2 pr-2">Product</th>
                    <th className="py-2 pr-2 text-right">Qty</th>
                    <th className="py-2 pr-2 text-right">Rate</th>
                    <th className="py-2 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {invoice.items.map((item) => (
                    <tr key={item.id} className="border-b border-border last:border-0 dark:border-dark-border">
                      <td className="py-2 pr-2">
                        <Link href={`/dashboard/b/${businessId}/products/${item.productId}`} className="hover:text-steel-blue dark:hover:text-sky-accent">
                          {item.product?.name ?? "Product"}
                        </Link>
                      </td>
                      <td className="py-2 pr-2 text-right tabular-nums">{item.quantity}</td>
                      <td className="py-2 pr-2 text-right tabular-nums">{formatMoney(item.unitPrice)}</td>
                      <td className="py-2 text-right tabular-nums">{formatMoney(item.lineTotal)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <dl className="mt-4 flex flex-col gap-1.5 border-t border-border pt-4 text-sm dark:border-dark-border">
              <div className="flex justify-between"><dt className="text-muted-foreground dark:text-dark-muted">Subtotal</dt><dd>{formatMoney(invoice.subtotal)}</dd></div>
              <div className="flex justify-between"><dt className="text-muted-foreground dark:text-dark-muted">Discount</dt><dd>-{formatMoney(invoice.discount)}</dd></div>
              <div className="flex justify-between"><dt className="text-muted-foreground dark:text-dark-muted">Tax</dt><dd>{formatMoney(invoice.taxAmount)}</dd></div>
              <div className="flex justify-between font-semibold"><dt>Total</dt><dd>{formatMoney(invoice.total)}</dd></div>
            </dl>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Status timeline</CardTitle></CardHeader>
          <CardContent>
            <div className="flex flex-col gap-4">
              {timeline.map((step, i) => (
                <div key={i} className="flex items-start gap-3">
                  <step.icon size={16} className={`mt-0.5 shrink-0 ${step.color}`} />
                  <div>
                    <p className="text-sm font-medium text-charcoal dark:text-dark-text">{step.label}</p>
                    <p className="text-xs text-muted-foreground dark:text-dark-muted">
                      {new Date(step.at).toLocaleString("en-US", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}
                      {step.by ? ` · ${step.by}` : ""}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      {invoice.customer && (
        <RecordPaymentDialog
          businessId={businessId}
          customerId={invoice.customer.id}
          customerName={invoice.customer.name}
          outstanding={Math.min(invoice.customer.outstanding, Math.max(0, due))}
          invoiceId={invoice.id}
          open={paymentOpen}
          onOpenChange={setPaymentOpen}
          onSuccess={() => refetch()}
        />
      )}

      <Dialog open={cancelOpen} onOpenChange={setCancelOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Cancel {invoice.invoiceNumber}?</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground dark:text-dark-muted">
            Stock for every line will be returned to inventory, and any khata balance from this sale will be reversed. This can&apos;t be undone.
          </p>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="cancel-reason">Reason</Label>
            <Input id="cancel-reason" value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} placeholder="Why this invoice is being cancelled" />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCancelOpen(false)}>Keep invoice</Button>
            <Button variant="destructive" onClick={handleCancel} disabled={!cancelReason.trim()} loading={updateStatus.isPending}>
              Cancel invoice
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
