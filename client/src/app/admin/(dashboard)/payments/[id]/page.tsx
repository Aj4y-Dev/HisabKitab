"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, RefreshCw, Undo2 } from "lucide-react";
import PageHeader from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import StatusBadge from "@/components/ui/status-badge";
import DetailSkeleton from "@/components/ui/skeleton-detail";
import ErrorState from "@/components/ui/error-state";
import { useToast } from "@/components/ui/toast";
import Timestamp from "@/components/admin/timestamp";
import AuditHistoryLink from "@/components/admin/audit-history-link";
import { useAdminPermissions } from "@/features/admin-permissions/use-admin-permissions";
import { useAdminPayment, useAdminPaymentCheckStatus, useAdminPaymentMarkRefunded } from "@/features/admin-payments/hooks";
import { formatMoney } from "@/utils/format";
import { getErrorMessage } from "@/api/errors";
import type { AdminPaymentStatus, AdminPaymentEvent } from "@/api/admin-types";

const STATUS_META: Record<AdminPaymentStatus, { label: string; className: string }> = {
  completed: { label: "Completed", className: "bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400" },
  pending: { label: "Pending", className: "bg-pale-blue-grey dark:bg-dark-surface-2 text-steel-blue dark:text-sky-accent" },
  failed: { label: "Failed", className: "bg-red-50 dark:bg-red-500/15 text-red-600 dark:text-red-400" },
  expired: { label: "Expired", className: "bg-marigold-light dark:bg-marigold/20 text-marigold-dark dark:text-marigold" },
  refunded: { label: "Refunded", className: "bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400" },
};

const EVENT_LABEL: Record<AdminPaymentEvent["type"], string> = {
  CREATED: "Created",
  VERIFIED: "Verified with gateway",
  COMPLETED: "Completed",
  FAILED: "Failed",
  EXPIRED: "Expired",
  REFUNDED: "Refunded",
};

export default function AdminPaymentDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { toast } = useToast();
  const { can } = useAdminPermissions();

  const { data: payment, isLoading, isError, refetch } = useAdminPayment(id);
  const checkStatus = useAdminPaymentCheckStatus(id);
  const markRefunded = useAdminPaymentMarkRefunded(id);
  const [refundOpen, setRefundOpen] = useState(false);
  const [refundReason, setRefundReason] = useState("");
  const [keepAccess, setKeepAccess] = useState(false);

  const canRefund = can("payments", "refund");

  if (isLoading) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Payment" description="Loading…" />
        <DetailSkeleton />
      </div>
    );
  }
  if (isError || !payment) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Payment" description="Couldn't load this payment." />
        <ErrorState onRetry={() => refetch()} />
      </div>
    );
  }

  async function handleCheckStatus() {
    try {
      await checkStatus.mutateAsync();
      toast({ title: "Status refreshed.", variant: "success" });
      refetch();
    } catch (err) {
      toast({ title: "That didn't work", description: getErrorMessage(err, ""), variant: "error" });
    }
  }

  async function handleRefund() {
    if (refundReason.trim().length < 10) return;
    try {
      await markRefunded.mutateAsync({ reason: refundReason.trim(), keepAccess });
      toast({ title: "Payment marked refunded.", variant: "success" });
      setRefundOpen(false);
      setRefundReason("");
      refetch();
    } catch (err) {
      toast({ title: "That didn't work", description: getErrorMessage(err, ""), variant: "error" });
    }
  }

  const statusMeta = STATUS_META[payment.status];

  return (
    <div className="flex flex-col gap-6">
      <Link href="/admin/payments" className="inline-flex w-fit items-center gap-1.5 text-sm text-muted-foreground hover:text-steel-blue dark:text-dark-muted dark:hover:text-sky-accent">
        <ArrowLeft size={14} />
        Back to payments
      </Link>

      <PageHeader title={payment.orderId} description={payment.accountEmail}>
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge label={statusMeta.label} className={statusMeta.className} />
          <AuditHistoryLink targetType="payment" targetId={payment.id} />
          {payment.status === "pending" && (
            <Button size="sm" variant="outline" loading={checkStatus.isPending} onClick={handleCheckStatus}>
              <RefreshCw size={14} />
              Check status
            </Button>
          )}
          {payment.status === "completed" && canRefund && (
            <Button size="sm" variant="outline" onClick={() => setRefundOpen(true)}>
              <Undo2 size={14} />
              Mark refunded
            </Button>
          )}
        </div>
      </PageHeader>

      {payment.status === "refunded" && (
        <div className="rounded-lg border border-indigo-200 bg-indigo-50 px-4 py-3 text-sm text-indigo-700 dark:border-indigo-500/30 dark:bg-indigo-500/10 dark:text-indigo-400">
          Refunded on <Timestamp iso={payment.refundedAt} />. Reason: {payment.refundReason}. Access {payment.keptAccessAfterRefund ? "was kept" : "was revoked"} for this account.
        </div>
      )}
      {payment.status === "failed" && payment.failureReason && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-400">
          {payment.failureReason}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card><CardHeader><CardTitle className="text-xs font-medium text-muted-foreground dark:text-dark-muted">Amount</CardTitle></CardHeader><CardContent className="text-xl font-semibold">{formatMoney(payment.amount)}</CardContent></Card>
        <Card><CardHeader><CardTitle className="text-xs font-medium text-muted-foreground dark:text-dark-muted">Plan</CardTitle></CardHeader><CardContent className="text-xl font-semibold">{payment.planName} <span className="text-sm font-normal text-muted-foreground">({payment.billingCycle})</span></CardContent></Card>
        <Card><CardHeader><CardTitle className="text-xs font-medium text-muted-foreground dark:text-dark-muted">Gateway</CardTitle></CardHeader><CardContent className="text-xl font-semibold">{payment.gateway}</CardContent></Card>
        <Card><CardHeader><CardTitle className="text-xs font-medium text-muted-foreground dark:text-dark-muted">Gateway txn ID</CardTitle></CardHeader><CardContent className="text-xl font-semibold">{payment.gatewayTxnId ?? "—"}</CardContent></Card>
      </div>

      <Card>
        <CardHeader><CardTitle>Related subscription</CardTitle></CardHeader>
        <CardContent>
          <Link href={`/admin/subscriptions/${payment.subscriptionId}`} className="text-sm text-steel-blue hover:underline dark:text-sky-accent">
            View subscription {payment.subscriptionId}
          </Link>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Timeline</CardTitle></CardHeader>
        <CardContent className="flex flex-col gap-3">
          {payment.events.map((e) => (
            <div key={e.id} className="flex items-center justify-between gap-3 border-b border-border pb-3 text-sm last:border-0 last:pb-0 dark:border-dark-border">
              <span className="text-charcoal dark:text-dark-text">{EVENT_LABEL[e.type]}</span>
              <Timestamp iso={e.createdAt} className="text-xs text-muted-foreground dark:text-dark-muted" />
            </div>
          ))}
        </CardContent>
      </Card>

      <Dialog open={refundOpen} onOpenChange={setRefundOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Mark this payment refunded</DialogTitle></DialogHeader>
          <div className="flex flex-col gap-4">
            <p className="text-sm text-muted-foreground dark:text-dark-muted">
              This only updates HisabKitab&apos;s own record — the actual money refund must still be processed manually in the {payment.gateway === "ESEWA" ? "eSewa" : "Khalti"} merchant dashboard.
            </p>
            <label className="flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-2 dark:border-dark-border">
              <span className="text-sm text-charcoal dark:text-dark-text">Keep account access after refund</span>
              <Switch checked={keepAccess} onCheckedChange={setKeepAccess} />
            </label>
            <div>
              <label htmlFor="refund-reason" className="mb-1.5 block text-xs font-medium text-muted-foreground">Reason (required, min 10 characters)</label>
              <Textarea id="refund-reason" value={refundReason} onChange={(e) => setRefundReason(e.target.value)} rows={3} placeholder="Why is this payment being refunded?" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRefundOpen(false)}>Cancel</Button>
            <Button disabled={refundReason.trim().length < 10} loading={markRefunded.isPending} onClick={handleRefund}>
              Mark refunded
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
