"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  Ban,
  CheckCircle2,
  KeyRound,
  LogOut,
  Mail,
  RotateCcw,
  ShieldCheck,
  Trash2,
  Building2,
  Users as UsersIcon,
} from "lucide-react";
import PageHeader from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import StatusBadge from "@/components/ui/status-badge";
import DetailSkeleton from "@/components/ui/skeleton-detail";
import ErrorState from "@/components/ui/error-state";
import EmptyState from "@/components/ui/empty-state";
import ConfirmDialog from "@/components/ui/confirm-dialog";
import { useToast } from "@/components/ui/toast";
import ReasonConfirmDialog from "@/components/admin/reason-confirm-dialog";
import Timestamp from "@/components/admin/timestamp";
import AuditHistoryLink from "@/components/admin/audit-history-link";
import { useAdminPermissions } from "@/features/admin-permissions/use-admin-permissions";
import {
  useAdminAccount,
  useAdminAccountSuspend,
  useAdminAccountReactivate,
  useAdminAccountForceLogout,
  useAdminAccountSendPasswordReset,
  useAdminAccountResendVerification,
  useAdminAccountDelete,
  useAdminAccountRestore,
} from "@/features/admin-accounts/hooks";
import { useAdminAuditList } from "@/features/admin-audit/hooks";
import { formatMoney } from "@/utils/format";
import { getErrorMessage } from "@/api/errors";

const STATUS_META: Record<string, { label: string; className: string }> = {
  active: { label: "Active", className: "bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400" },
  suspended: { label: "Suspended", className: "bg-marigold-light dark:bg-marigold/20 text-marigold-dark dark:text-marigold" },
  deleted: { label: "Deleted", className: "bg-red-50 dark:bg-red-500/15 text-red-600 dark:text-red-400" },
};

type ActionDialog = "suspend" | "reactivate" | "force-logout" | "delete" | "restore" | "reset-password" | "resend-verification" | null;

export default function AdminAccountDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { toast } = useToast();
  const { can } = useAdminPermissions();

  const { data: account, isLoading, isError, refetch } = useAdminAccount(id);
  const suspend = useAdminAccountSuspend(id);
  const reactivate = useAdminAccountReactivate(id);
  const forceLogout = useAdminAccountForceLogout(id);
  const sendPasswordReset = useAdminAccountSendPasswordReset(id);
  const resendVerification = useAdminAccountResendVerification(id);
  const deleteAccount = useAdminAccountDelete(id);
  const restore = useAdminAccountRestore(id);

  const [dialog, setDialog] = useState<ActionDialog>(null);

  const canSuspend = can("accounts", "suspend");
  const canReactivate = can("accounts", "reactivate");
  const canForceLogout = can("accounts", "force_logout");
  const canSendPasswordReset = can("accounts", "send_password_reset");
  const canResendVerification = can("accounts", "resend_verification");
  const canDelete = can("accounts", "delete");
  const canRestore = can("accounts", "restore");
  const canViewAudit = can("audit", "read");

  const auditQuery = useAdminAuditList({ page: 1, limit: 20, targetType: "account", targetId: id });

  if (isLoading) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Account" description="Loading…" />
        <DetailSkeleton />
      </div>
    );
  }

  if (isError || !account) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Account" description="Couldn't load this account." />
        <ErrorState onRetry={() => refetch()} />
      </div>
    );
  }

  async function runAction(
    mutation: { mutateAsync: (reason?: string) => Promise<unknown> },
    successMessage: string,
    reason?: string,
  ) {
    try {
      await mutation.mutateAsync(reason);
      toast({ title: successMessage, variant: "success" });
      setDialog(null);
      refetch();
    } catch (err) {
      toast({ title: "That didn't work", description: getErrorMessage(err, ""), variant: "error" });
    }
  }

  const statusMeta = STATUS_META[account.status];

  return (
    <div className="flex flex-col gap-6">
      <Link href="/admin/accounts" className="inline-flex w-fit items-center gap-1.5 text-sm text-muted-foreground hover:text-steel-blue dark:text-dark-muted dark:hover:text-sky-accent">
        <ArrowLeft size={14} />
        Back to accounts
      </Link>

      <PageHeader title={account.fullName} description={account.email}>
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge label={statusMeta.label} className={statusMeta.className} />
          {account.status === "active" && canSuspend && (
            <Button size="sm" variant="outline" onClick={() => setDialog("suspend")}>
              <Ban size={14} />
              Suspend
            </Button>
          )}
          {account.status === "suspended" && canReactivate && (
            <Button size="sm" variant="outline" onClick={() => setDialog("reactivate")}>
              <CheckCircle2 size={14} />
              Reactivate
            </Button>
          )}
          {account.status !== "deleted" && canForceLogout && (
            <Button size="sm" variant="outline" onClick={() => setDialog("force-logout")}>
              <LogOut size={14} />
              Force logout
            </Button>
          )}
          {account.status !== "deleted" && canSendPasswordReset && (
            <Button size="sm" variant="outline" onClick={() => setDialog("reset-password")}>
              <KeyRound size={14} />
              Send password reset
            </Button>
          )}
          {account.status !== "deleted" && !account.emailVerified && canResendVerification && (
            <Button size="sm" variant="outline" onClick={() => setDialog("resend-verification")}>
              <Mail size={14} />
              Resend verification
            </Button>
          )}
          {account.status !== "deleted" && canDelete && (
            <Button size="sm" variant="outline" onClick={() => setDialog("delete")}>
              <Trash2 size={14} />
              Delete
            </Button>
          )}
          {account.status === "deleted" && canRestore && (
            <Button size="sm" variant="outline" onClick={() => setDialog("restore")}>
              <RotateCcw size={14} />
              Restore
            </Button>
          )}
        </div>
      </PageHeader>

      {account.status === "suspended" && (
        <div className="rounded-lg border border-marigold/30 bg-marigold-light px-4 py-3 text-sm text-marigold-dark dark:border-marigold/20 dark:bg-marigold/10 dark:text-marigold">
          Suspended by {account.suspendedBy} on <Timestamp iso={account.suspendedAt} />. Reason: {account.suspendedReason}
        </div>
      )}
      {account.status === "deleted" && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-400">
          Deleted by {account.deletedBy} on <Timestamp iso={account.deletedAt} />. Reason: {account.deletedReason}
          {account.purgeScheduledFor && <> · Scheduled for permanent deletion on <Timestamp iso={account.purgeScheduledFor} />.</>}
        </div>
      )}

      <Tabs defaultValue="overview">
        <TabsList>
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="workspaces">Workspaces</TabsTrigger>
          <TabsTrigger value="subscription">Subscription</TabsTrigger>
          <TabsTrigger value="usage">Usage</TabsTrigger>
          <TabsTrigger value="sessions">Sessions</TabsTrigger>
          <TabsTrigger value="security">Security</TabsTrigger>
          {canViewAudit && <TabsTrigger value="audit">Audit</TabsTrigger>}
        </TabsList>

        <TabsContent value="overview" className="mt-4">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card><CardHeader><CardTitle className="text-xs font-medium text-muted-foreground dark:text-dark-muted">Plan</CardTitle></CardHeader><CardContent className="text-xl font-semibold">{account.planName}</CardContent></Card>
            <Card><CardHeader><CardTitle className="text-xs font-medium text-muted-foreground dark:text-dark-muted">Phone</CardTitle></CardHeader><CardContent className="text-xl font-semibold">{account.phone ?? "—"}</CardContent></Card>
            <Card><CardHeader><CardTitle className="text-xs font-medium text-muted-foreground dark:text-dark-muted">Email verified</CardTitle></CardHeader><CardContent className="text-xl font-semibold">{account.emailVerified ? "Yes" : "No"}</CardContent></Card>
            <Card><CardHeader><CardTitle className="text-xs font-medium text-muted-foreground dark:text-dark-muted">Member since</CardTitle></CardHeader><CardContent className="text-xl font-semibold"><Timestamp iso={account.createdAt} /></CardContent></Card>
          </div>
        </TabsContent>

        <TabsContent value="workspaces" className="mt-4">
          {account.workspaces.businesses.length === 0 && account.workspaces.families.length === 0 ? (
            <EmptyState icon={Building2} title="No workspaces" description="This account hasn't created a business or family workspace." />
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              {account.workspaces.businesses.map((b) => (
                <Card key={b.id}>
                  <CardHeader><CardTitle className="flex items-center gap-2"><Building2 size={16} />{b.name}</CardTitle></CardHeader>
                  <CardContent className="flex flex-col gap-1 text-sm text-muted-foreground dark:text-dark-muted">
                    <p>Status: {b.status}</p>
                    <p>{b.staffCount} staff · {b.productCount} products</p>
                  </CardContent>
                </Card>
              ))}
              {account.workspaces.families.map((f) => (
                <Card key={f.id}>
                  <CardHeader><CardTitle className="flex items-center gap-2"><UsersIcon size={16} />{f.name}</CardTitle></CardHeader>
                  <CardContent className="flex flex-col gap-1 text-sm text-muted-foreground dark:text-dark-muted">
                    <p>Status: {f.status}</p>
                    <p>{f.memberCount} members</p>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="subscription" className="mt-4 flex flex-col gap-4">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card><CardHeader><CardTitle className="text-xs font-medium text-muted-foreground dark:text-dark-muted">Plan</CardTitle></CardHeader><CardContent className="text-xl font-semibold">{account.subscription.planName}</CardContent></Card>
            <Card><CardHeader><CardTitle className="text-xs font-medium text-muted-foreground dark:text-dark-muted">Status</CardTitle></CardHeader><CardContent className="text-xl font-semibold capitalize">{account.subscription.status}</CardContent></Card>
            <Card><CardHeader><CardTitle className="text-xs font-medium text-muted-foreground dark:text-dark-muted">Billing cycle</CardTitle></CardHeader><CardContent className="text-xl font-semibold capitalize">{account.subscription.billingCycle}</CardContent></Card>
            <Card><CardHeader><CardTitle className="text-xs font-medium text-muted-foreground dark:text-dark-muted">Expires</CardTitle></CardHeader><CardContent className="text-xl font-semibold"><Timestamp iso={account.subscription.expiresAt} /></CardContent></Card>
          </div>
          <Card>
            <CardHeader><CardTitle>Events</CardTitle></CardHeader>
            <CardContent className="flex flex-col gap-2">
              {account.subscription.events.map((e) => (
                <div key={e.id} className="flex items-center justify-between text-sm">
                  <span className="text-charcoal dark:text-dark-text">{e.type}</span>
                  <Timestamp iso={e.createdAt} />
                </div>
              ))}
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>Payments</CardTitle></CardHeader>
            <CardContent>
              {account.subscription.payments.length === 0 ? (
                <p className="text-sm text-muted-foreground dark:text-dark-muted">No payments on this subscription.</p>
              ) : (
                <div className="flex flex-col gap-2">
                  {account.subscription.payments.map((p) => (
                    <div key={p.id} className="flex items-center justify-between text-sm">
                      <span className="text-charcoal dark:text-dark-text">{p.orderId} · {p.gateway}</span>
                      <span className="font-semibold">{formatMoney(p.amount)}</span>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="usage" className="mt-4">
          <div className="grid gap-4 sm:grid-cols-3">
            {Object.entries(account.usage).map(([key, u]) => (
              <Card key={key}>
                <CardHeader><CardTitle className="text-xs font-medium capitalize text-muted-foreground dark:text-dark-muted">{key}</CardTitle></CardHeader>
                <CardContent className="text-xl font-semibold">{u.used} {u.limit !== null ? `/ ${u.limit}` : "(unlimited)"}</CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>

        <TabsContent value="sessions" className="mt-4">
          {account.sessions.length === 0 ? (
            <EmptyState icon={LogOut} title="No active sessions" description="Nothing to force-logout right now." />
          ) : (
            <div className="flex flex-col gap-2">
              {account.sessions.map((s) => (
                <Card key={s.id}>
                  <CardContent className="flex items-center justify-between text-sm">
                    <div>
                      <p className="font-medium text-charcoal dark:text-dark-text">{s.device ?? "Unknown device"}</p>
                      <p className="text-xs text-muted-foreground dark:text-dark-muted">{s.ipAddress ?? "Unknown IP"}</p>
                    </div>
                    <Timestamp iso={s.lastActiveAt} />
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="security" className="mt-4">
          {account.securityEvents.length === 0 ? (
            <EmptyState icon={ShieldCheck} title="No security events" description="Login attempts and account changes will show up here." />
          ) : (
            <div className="flex flex-col gap-2">
              {account.securityEvents.map((e) => (
                <Card key={e.id}>
                  <CardContent className="flex items-center justify-between text-sm">
                    <div>
                      <p className="font-medium text-charcoal dark:text-dark-text">{e.action}</p>
                      <p className="text-xs text-muted-foreground dark:text-dark-muted">{e.device ?? "—"} · {e.ipAddress ?? "—"}</p>
                    </div>
                    <Timestamp iso={e.createdAt} />
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        {canViewAudit && (
          <TabsContent value="audit" className="mt-4 flex flex-col gap-3">
            <div className="flex justify-end">
              <AuditHistoryLink targetType="account" targetId={id} />
            </div>
            {auditQuery.isLoading ? (
              <p className="text-sm text-muted-foreground dark:text-dark-muted">Loading…</p>
            ) : !auditQuery.data?.data.length ? (
              <EmptyState icon={ShieldCheck} title="No audit entries" description="Admin actions taken on this account will show up here." />
            ) : (
              <div className="flex flex-col gap-2">
                {auditQuery.data.data.map((row) => (
                  <Card key={row.id}>
                    <CardContent className="flex items-center justify-between text-sm">
                      <div>
                        <p className="font-medium text-charcoal dark:text-dark-text">{row.action}</p>
                        <p className="text-xs text-muted-foreground dark:text-dark-muted">{row.adminEmail}</p>
                      </div>
                      <Timestamp iso={row.createdAt} />
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </TabsContent>
        )}
      </Tabs>

      <ReasonConfirmDialog
        open={dialog === "suspend"}
        onClose={() => setDialog(null)}
        onConfirm={(reason) => runAction(suspend, "Account suspended.", reason)}
        title="Suspend this account?"
        message={`${account.fullName} will immediately lose access to HisabKitab.`}
        confirmLabel="Suspend"
        loading={suspend.isPending}
      />
      <ReasonConfirmDialog
        open={dialog === "reactivate"}
        onClose={() => setDialog(null)}
        onConfirm={(reason) => runAction(reactivate, "Account reactivated.", reason)}
        title="Reactivate this account?"
        message={`${account.fullName} will regain access to HisabKitab.`}
        confirmLabel="Reactivate"
        variant="warning"
        loading={reactivate.isPending}
      />
      <ReasonConfirmDialog
        open={dialog === "force-logout"}
        onClose={() => setDialog(null)}
        onConfirm={(reason) => runAction(forceLogout, "Every session was signed out.", reason)}
        title="Force logout everywhere?"
        message={`${account.fullName} will be signed out of every device immediately.`}
        confirmLabel="Force logout"
        loading={forceLogout.isPending}
      />
      <ReasonConfirmDialog
        open={dialog === "delete"}
        onClose={() => setDialog(null)}
        onConfirm={(reason) => runAction(deleteAccount, "Account deleted. It will be purged in 30 days unless restored.", reason)}
        title="Delete this account?"
        message={`${account.fullName}'s account will be soft-deleted with a 30-day grace period before permanent purge.`}
        confirmLabel="Delete"
        loading={deleteAccount.isPending}
      />
      <ReasonConfirmDialog
        open={dialog === "restore"}
        onClose={() => setDialog(null)}
        onConfirm={(reason) => runAction(restore, "Account restored.", reason)}
        title="Restore this account?"
        message={`${account.fullName}'s account will be reactivated and removed from the purge schedule.`}
        confirmLabel="Restore"
        variant="warning"
        loading={restore.isPending}
      />
      <ConfirmDialog
        open={dialog === "reset-password"}
        onClose={() => setDialog(null)}
        onConfirm={() => runAction(sendPasswordReset, "Password reset email sent.")}
        title="Send a password reset email?"
        message={`A password reset link will be emailed to ${account.email}.`}
        confirmLabel="Send email"
        variant="warning"
      />
      <ConfirmDialog
        open={dialog === "resend-verification"}
        onClose={() => setDialog(null)}
        onConfirm={() => runAction(resendVerification, "Verification email re-sent.")}
        title="Resend the verification email?"
        message={`A new verification link will be emailed to ${account.email}.`}
        confirmLabel="Resend"
        variant="warning"
      />
    </div>
  );
}
