"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, SlidersHorizontal, Clock, XCircle, ArrowRight } from "lucide-react";
import PageHeader from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import DatePicker from "@/components/ui/date-picker";
import StatusBadge from "@/components/ui/status-badge";
import DetailSkeleton from "@/components/ui/skeleton-detail";
import ErrorState from "@/components/ui/error-state";
import EmptyState from "@/components/ui/empty-state";
import { useToast } from "@/components/ui/toast";
import ReasonConfirmDialog from "@/components/admin/reason-confirm-dialog";
import Timestamp from "@/components/admin/timestamp";
import AuditHistoryLink from "@/components/admin/audit-history-link";
import { useAdminPermissions } from "@/features/admin-permissions/use-admin-permissions";
import { useAdminSubscription, useAdminSubscriptionOverride, useAdminSubscriptionExtendTrial, useAdminSubscriptionCancel } from "@/features/admin-subscriptions/hooks";
import { formatMoney } from "@/utils/format";
import { getErrorMessage } from "@/api/errors";
import type { SubscriptionStatus, AdminSubscriptionEvent } from "@/api/admin-types";

const STATUS_META: Record<SubscriptionStatus, { label: string; className: string }> = {
  trial: { label: "Trial", className: "bg-pale-blue-grey dark:bg-dark-surface-2 text-steel-blue dark:text-sky-accent" },
  active: { label: "Active", className: "bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400" },
  expired: { label: "Expired", className: "bg-marigold-light dark:bg-marigold/20 text-marigold-dark dark:text-marigold" },
  cancelled: { label: "Cancelled", className: "bg-red-50 dark:bg-red-500/15 text-red-600 dark:text-red-400" },
};
const PLAN_OPTIONS = ["Free", "Basic", "Pro", "Enterprise"];
const MAX_TRIAL_DAYS = 90;

function EventLabel({ event }: { event: AdminSubscriptionEvent }) {
  const meta = event.metadata as Record<string, unknown>;
  switch (event.type) {
    case "CREATED":
      return <span>Subscription created on {String(meta.planName ?? "")}</span>;
    case "PLAN_CHANGED":
      return <span>Plan changed: {String(meta.fromPlan ?? "")} → {String(meta.toPlan ?? "")}{meta.scheduled ? " (scheduled)" : ""}</span>;
    case "RENEWED":
      return <span>Renewed</span>;
    case "TRIAL_EXTENDED":
      return <span>Trial extended by {String(meta.days ?? "?")} days by {String(meta.adminName ?? "an admin")} — {String(meta.reason ?? "")}</span>;
    case "CANCELLED":
      return <span>Cancelled by {String(meta.adminName ?? "an admin")}, fell back to Free — {String(meta.reason ?? "")}</span>;
    case "EXPIRED":
      return <span>Expired</span>;
    case "ADMIN_OVERRIDE":
      return <span>Overridden by {String(meta.adminName ?? "an admin")} — {String(meta.reason ?? "")}</span>;
    default:
      return <span>{event.type}</span>;
  }
}

export default function AdminSubscriptionDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { toast } = useToast();
  const { can } = useAdminPermissions();

  const { data: sub, isLoading, isError, refetch } = useAdminSubscription(id);
  const override = useAdminSubscriptionOverride(id);
  const extendTrial = useAdminSubscriptionExtendTrial(id);
  const cancel = useAdminSubscriptionCancel(id);

  const [overrideOpen, setOverrideOpen] = useState(false);
  const [overridePlan, setOverridePlan] = useState("");
  const [overrideExpiry, setOverrideExpiry] = useState<Date | null>(null);
  const [overrideReason, setOverrideReason] = useState("");

  const [extendOpen, setExtendOpen] = useState(false);
  const [extendDays, setExtendDays] = useState("30");
  const [extendReason, setExtendReason] = useState("");

  const [cancelOpen, setCancelOpen] = useState(false);

  const canOverride = can("subscriptions", "override");
  const canExtend = can("subscriptions", "extend_trial");
  const canCancel = can("subscriptions", "cancel");

  if (isLoading) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Subscription" description="Loading…" />
        <DetailSkeleton />
      </div>
    );
  }
  if (isError || !sub) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Subscription" description="Couldn't load this subscription." />
        <ErrorState onRetry={() => refetch()} />
      </div>
    );
  }

  async function handleOverride() {
    if (!overridePlan || !overrideExpiry || overrideReason.trim().length < 10) return;
    try {
      await override.mutateAsync({ reason: overrideReason.trim(), planName: overridePlan, expiresAt: overrideExpiry.toISOString() });
      toast({ title: "Subscription overridden.", variant: "success" });
      setOverrideOpen(false);
      setOverrideReason("");
      refetch();
    } catch (err) {
      toast({ title: "That didn't work", description: getErrorMessage(err, ""), variant: "error" });
    }
  }

  async function handleExtend() {
    const days = Number(extendDays);
    if (!Number.isFinite(days) || days <= 0 || days > MAX_TRIAL_DAYS || extendReason.trim().length < 10) return;
    try {
      await extendTrial.mutateAsync({ reason: extendReason.trim(), days });
      toast({ title: `Trial extended by ${days} days.`, variant: "success" });
      setExtendOpen(false);
      setExtendReason("");
      refetch();
    } catch (err) {
      toast({ title: "That didn't work", description: getErrorMessage(err, ""), variant: "error" });
    }
  }

  async function handleCancel(reason: string) {
    try {
      await cancel.mutateAsync({ reason });
      toast({ title: "Subscription cancelled — account fell back to the Free plan.", variant: "success" });
      setCancelOpen(false);
      refetch();
    } catch (err) {
      toast({ title: "That didn't work", description: getErrorMessage(err, ""), variant: "error" });
    }
  }

  const statusMeta = STATUS_META[sub.status];

  return (
    <div className="flex flex-col gap-6">
      <Link href="/admin/subscriptions" className="inline-flex w-fit items-center gap-1.5 text-sm text-muted-foreground hover:text-steel-blue dark:text-dark-muted dark:hover:text-sky-accent">
        <ArrowLeft size={14} />
        Back to subscriptions
      </Link>

      <PageHeader title={sub.accountEmail} description={`Subscription ${sub.id}`}>
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge label={statusMeta.label} className={statusMeta.className} />
          <AuditHistoryLink targetType="subscription" targetId={sub.id} />
          {canOverride && (
            <Button size="sm" variant="outline" onClick={() => { setOverridePlan(sub.planName); setOverrideExpiry(new Date(sub.expiresAt)); setOverrideOpen(true); }}>
              <SlidersHorizontal size={14} />
              Override
            </Button>
          )}
          {canExtend && (
            <Button size="sm" variant="outline" onClick={() => setExtendOpen(true)}>
              <Clock size={14} />
              Extend trial
            </Button>
          )}
          {canCancel && sub.status !== "cancelled" && (
            <Button size="sm" variant="outline" onClick={() => setCancelOpen(true)}>
              <XCircle size={14} />
              Cancel
            </Button>
          )}
        </div>
      </PageHeader>

      {sub.pendingDowngrade && (
        <div className="rounded-lg border border-marigold/30 bg-marigold-light px-4 py-3 text-sm text-marigold-dark dark:border-marigold/20 dark:bg-marigold/10 dark:text-marigold">
          Scheduled to downgrade to {sub.pendingDowngrade.planName} on <Timestamp iso={sub.pendingDowngrade.effectiveAt} />.
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card><CardHeader><CardTitle className="text-xs font-medium text-muted-foreground dark:text-dark-muted">Plan</CardTitle></CardHeader><CardContent className="text-xl font-semibold">{sub.planName}</CardContent></Card>
        <Card><CardHeader><CardTitle className="text-xs font-medium text-muted-foreground dark:text-dark-muted">Billing cycle</CardTitle></CardHeader><CardContent className="text-xl font-semibold capitalize">{sub.billingCycle}</CardContent></Card>
        <Card><CardHeader><CardTitle className="text-xs font-medium text-muted-foreground dark:text-dark-muted">Started</CardTitle></CardHeader><CardContent className="text-xl font-semibold"><Timestamp iso={sub.startsAt} /></CardContent></Card>
        <Card><CardHeader><CardTitle className="text-xs font-medium text-muted-foreground dark:text-dark-muted">Expires</CardTitle></CardHeader><CardContent className="text-xl font-semibold"><Timestamp iso={sub.expiresAt} /></CardContent></Card>
      </div>

      <Card>
        <CardHeader><CardTitle>Events</CardTitle></CardHeader>
        <CardContent className="flex flex-col gap-3">
          {sub.events.length === 0 ? (
            <p className="text-sm text-muted-foreground dark:text-dark-muted">No events yet.</p>
          ) : (
            [...sub.events].reverse().map((e) => (
              <div key={e.id} className="flex items-start justify-between gap-3 border-b border-border pb-3 text-sm last:border-0 last:pb-0 dark:border-dark-border">
                <div className="text-charcoal dark:text-dark-text"><EventLabel event={e} /></div>
                <Timestamp iso={e.createdAt} className="shrink-0 text-xs text-muted-foreground dark:text-dark-muted" />
              </div>
            ))
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Payments</CardTitle></CardHeader>
        <CardContent>
          {sub.payments.length === 0 ? (
            <EmptyState icon={Clock} title="No payments" description="This subscription has no payment history yet." />
          ) : (
            <div className="flex flex-col gap-2">
              {sub.payments.map((p) => (
                <Link key={p.id} href={`/admin/payments/${p.id}`} className="flex items-center justify-between rounded-lg border border-border px-3 py-2 text-sm hover:border-steel-blue dark:border-dark-border dark:hover:border-sky-accent">
                  <span className="text-charcoal dark:text-dark-text">{p.orderId} · {p.gateway}</span>
                  <span className="font-semibold">{formatMoney(p.amount)}</span>
                </Link>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={overrideOpen} onOpenChange={setOverrideOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Override subscription</DialogTitle></DialogHeader>
          <div className="flex flex-col gap-4">
            <div className="flex items-center justify-center gap-3 rounded-lg border border-border bg-muted/30 p-3 text-sm dark:border-dark-border">
              <div className="text-center">
                <p className="text-xs text-muted-foreground">Before</p>
                <p className="font-semibold">{sub.planName}</p>
                <p className="text-xs text-muted-foreground"><Timestamp iso={sub.expiresAt} /></p>
              </div>
              <ArrowRight size={16} className="text-muted-foreground" />
              <div className="text-center">
                <p className="text-xs text-muted-foreground">After</p>
                <p className="font-semibold">{overridePlan || "—"}</p>
                <p className="text-xs text-muted-foreground">{overrideExpiry ? <Timestamp iso={overrideExpiry.toISOString()} /> : "—"}</p>
              </div>
            </div>
            <div>
              <label htmlFor="override-plan" className="mb-1.5 block text-xs font-medium text-muted-foreground">Plan</label>
              <Select value={overridePlan} onValueChange={setOverridePlan}>
                <SelectTrigger id="override-plan" className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {PLAN_OPTIONS.map((p) => (
                    <SelectItem key={p} value={p}>{p}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              {/* DatePicker (components/ui/date-picker.tsx) has no id/aria-labelledby prop to wire up — same gap as its other call sites in this app (e.g. the Reports page's DateRangePicker). */}
              <label className="mb-1.5 block text-xs font-medium text-muted-foreground">Expiry date</label>
              <DatePicker value={overrideExpiry} onChange={setOverrideExpiry} className="w-full" />
            </div>
            <div>
              <label htmlFor="override-reason" className="mb-1.5 block text-xs font-medium text-muted-foreground">Reason (required, min 10 characters)</label>
              <Textarea id="override-reason" value={overrideReason} onChange={(e) => setOverrideReason(e.target.value)} rows={3} placeholder="Why are you overriding this subscription?" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOverrideOpen(false)}>Cancel</Button>
            <Button disabled={!overridePlan || !overrideExpiry || overrideReason.trim().length < 10} loading={override.isPending} onClick={handleOverride}>
              Confirm override
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={extendOpen} onOpenChange={setExtendOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Extend trial</DialogTitle></DialogHeader>
          <div className="flex flex-col gap-4">
            <div>
              <label htmlFor="extend-days" className="mb-1.5 block text-xs font-medium text-muted-foreground">Days to extend (max {MAX_TRIAL_DAYS})</label>
              <Input id="extend-days" type="number" min={1} max={MAX_TRIAL_DAYS} value={extendDays} onChange={(e) => setExtendDays(e.target.value)} />
            </div>
            <div>
              <label htmlFor="extend-reason" className="mb-1.5 block text-xs font-medium text-muted-foreground">Reason (required, min 10 characters)</label>
              <Textarea id="extend-reason" value={extendReason} onChange={(e) => setExtendReason(e.target.value)} rows={3} placeholder="Why extend this trial?" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setExtendOpen(false)}>Cancel</Button>
            <Button
              disabled={!Number.isFinite(Number(extendDays)) || Number(extendDays) <= 0 || Number(extendDays) > MAX_TRIAL_DAYS || extendReason.trim().length < 10}
              loading={extendTrial.isPending}
              onClick={handleExtend}
            >
              Confirm extension
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ReasonConfirmDialog
        open={cancelOpen}
        onClose={() => setCancelOpen(false)}
        onConfirm={handleCancel}
        title="Cancel this subscription?"
        message={`${sub.accountEmail} will fall back to the Free plan immediately. They keep their data but lose access to ${sub.planName} features.`}
        confirmLabel="Cancel subscription"
        loading={cancel.isPending}
      />
    </div>
  );
}
