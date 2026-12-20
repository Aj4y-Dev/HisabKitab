"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Ban, CheckCircle2, AlertTriangle, Receipt, PiggyBank, Users2 } from "lucide-react";
import PageHeader from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import StatusBadge from "@/components/ui/status-badge";
import DetailSkeleton from "@/components/ui/skeleton-detail";
import ErrorState from "@/components/ui/error-state";
import { useToast } from "@/components/ui/toast";
import ReasonConfirmDialog from "@/components/admin/reason-confirm-dialog";
import Timestamp from "@/components/admin/timestamp";
import AuditHistoryLink from "@/components/admin/audit-history-link";
import { useAdminPermissions } from "@/features/admin-permissions/use-admin-permissions";
import { useAdminFamily, useAdminFamilySuspend, useAdminFamilyReactivate } from "@/features/admin-workspaces/hooks";
import { getErrorMessage } from "@/api/errors";

export default function AdminFamilyDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { toast } = useToast();
  const { can } = useAdminPermissions();

  const { data: family, isLoading, isError, refetch } = useAdminFamily(id);
  const suspend = useAdminFamilySuspend(id);
  const reactivate = useAdminFamilyReactivate(id);
  const [dialog, setDialog] = useState<"suspend" | "reactivate" | null>(null);

  const canSuspend = can("workspaces", "suspend");
  const canReactivate = can("workspaces", "reactivate");

  if (isLoading) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Family" description="Loading…" />
        <DetailSkeleton />
      </div>
    );
  }
  if (isError || !family) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Family" description="Couldn't load this family." />
        <ErrorState onRetry={() => refetch()} />
      </div>
    );
  }

  async function runAction(mutation: { mutateAsync: (reason: string) => Promise<unknown> }, successMessage: string, reason: string) {
    try {
      await mutation.mutateAsync(reason);
      toast({ title: successMessage, variant: "success" });
      setDialog(null);
      refetch();
    } catch (err) {
      toast({ title: "That didn't work", description: getErrorMessage(err, ""), variant: "error" });
    }
  }

  const isSystemCascade = family.suspendedReasonCode === "ACCOUNT_DELETED";

  return (
    <div className="flex flex-col gap-6">
      <Link href="/admin/workspaces" className="inline-flex w-fit items-center gap-1.5 text-sm text-muted-foreground hover:text-steel-blue dark:text-dark-muted dark:hover:text-sky-accent">
        <ArrowLeft size={14} />
        Back to workspaces
      </Link>

      <PageHeader title={family.name} description={`Owned by ${family.ownerEmail}`}>
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge
            label={family.status === "ACTIVE" ? "Active" : "Suspended"}
            className={family.status === "ACTIVE" ? "bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400" : "bg-marigold-light dark:bg-marigold/20 text-marigold-dark dark:text-marigold"}
          />
          <AuditHistoryLink targetType="workspace" targetId={family.id} />
          {family.status === "ACTIVE" && canSuspend && (
            <Button size="sm" variant="outline" onClick={() => setDialog("suspend")}>
              <Ban size={14} />
              Suspend
            </Button>
          )}
          {family.status === "SUSPENDED" && canReactivate && (
            <Button size="sm" variant="outline" onClick={() => setDialog("reactivate")}>
              <CheckCircle2 size={14} />
              Reactivate
            </Button>
          )}
        </div>
      </PageHeader>

      {family.status === "SUSPENDED" && (
        <div className={`rounded-lg border px-4 py-3 text-sm ${isSystemCascade ? "border-red-200 bg-red-50 text-red-600 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-400" : "border-marigold/30 bg-marigold-light text-marigold-dark dark:border-marigold/20 dark:bg-marigold/10 dark:text-marigold"}`}>
          Suspended by {family.suspendedBy} on <Timestamp iso={family.suspendedAt} />. Reason: {family.suspendedReason}
          {isSystemCascade && " This was an automatic system suspension, not an admin action."}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card><CardHeader><CardTitle className="text-xs font-medium text-muted-foreground dark:text-dark-muted">Plan</CardTitle></CardHeader><CardContent className="text-xl font-semibold">{family.planName}</CardContent></Card>
        <Card><CardHeader><CardTitle className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground dark:text-dark-muted"><Users2 size={13} />Members</CardTitle></CardHeader><CardContent className="text-xl font-semibold">{family.memberCount}</CardContent></Card>
        <Card><CardHeader><CardTitle className="text-xs font-medium text-muted-foreground dark:text-dark-muted">Created</CardTitle></CardHeader><CardContent className="text-xl font-semibold"><Timestamp iso={family.createdAt} /></CardContent></Card>
        <Card><CardHeader><CardTitle className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground dark:text-dark-muted"><Receipt size={13} />Bills</CardTitle></CardHeader><CardContent className="text-xl font-semibold">{family.billCount}</CardContent></Card>
        <Card><CardHeader><CardTitle className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground dark:text-dark-muted"><PiggyBank size={13} />Savings goals</CardTitle></CardHeader><CardContent className="text-xl font-semibold">{family.savingsGoalCount}</CardContent></Card>
      </div>

      <p className="flex items-center gap-1.5 text-xs text-muted-foreground dark:text-dark-muted">
        <AlertTriangle size={12} />
        This view shows metadata and counts only — family incomes, expenses, and loans are never exposed to the admin panel.
      </p>

      <ReasonConfirmDialog
        open={dialog === "suspend"}
        onClose={() => setDialog(null)}
        onConfirm={(reason) => runAction(suspend, "Family suspended.", reason)}
        title="Suspend this family?"
        message={`${family.name} will immediately lose access to HisabKitab.`}
        confirmLabel="Suspend"
        loading={suspend.isPending}
      />
      <ReasonConfirmDialog
        open={dialog === "reactivate"}
        onClose={() => setDialog(null)}
        onConfirm={(reason) => runAction(reactivate, "Family reactivated.", reason)}
        title="Reactivate this family?"
        message={
          isSystemCascade
            ? `Warning: this family was suspended automatically because its owner account (${family.ownerEmail}) was deleted. Reactivating it does not restore the owner account — confirm that's intended first.`
            : `${family.name} will regain access to HisabKitab.`
        }
        confirmLabel="Reactivate"
        variant="warning"
        loading={reactivate.isPending}
      />
    </div>
  );
}
