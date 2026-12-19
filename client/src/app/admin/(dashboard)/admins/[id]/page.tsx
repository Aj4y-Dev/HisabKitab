"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, ArrowRight, ShieldCheck, ShieldAlert, ShieldOff, UserCog, RotateCcw, KeyRound } from "lucide-react";
import PageHeader from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import StatusBadge from "@/components/ui/status-badge";
import DetailSkeleton from "@/components/ui/skeleton-detail";
import ErrorState from "@/components/ui/error-state";
import EmptyState from "@/components/ui/empty-state";
import { useToast } from "@/components/ui/toast";
import ReasonConfirmDialog from "@/components/admin/reason-confirm-dialog";
import Timestamp from "@/components/admin/timestamp";
import { useAdminAuth } from "@/lib/admin-auth-context";
import { useAdminPermissions } from "@/features/admin-permissions/use-admin-permissions";
import { effectivePermissions, groupPermissionsByResource, resourceLabel, actionLabel } from "@/features/admin-permissions/matrix";
import {
  useAdminAdmin,
  useAdminAdminChangeRole,
  useAdminAdminDeactivate,
  useAdminAdminReactivate,
  useAdminAdminResetMfa,
} from "@/features/admin-admins/hooks";
import type { AdminAdminRowStatus, AdminRoleName } from "@/api/admin-types";
import { getErrorMessage } from "@/api/errors";

const STATUS_META: Record<AdminAdminRowStatus, { label: string; className: string }> = {
  active: { label: "Active", className: "bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400" },
  pending: { label: "Invited", className: "bg-pale-blue-grey dark:bg-dark-surface-2 text-steel-blue dark:text-sky-accent" },
  deactivated: { label: "Deactivated", className: "bg-red-50 dark:bg-red-500/15 text-red-600 dark:text-red-400" },
};

const ROLE_OPTIONS: AdminRoleName[] = ["SUPER_ADMIN", "SUPPORT", "BILLING", "MODERATOR", "ANALYST"];
const ROLE_LABEL: Record<AdminRoleName, string> = {
  SUPER_ADMIN: "Super Admin",
  SUPPORT: "Support",
  BILLING: "Billing",
  MODERATOR: "Moderator",
  ANALYST: "Analyst",
};

function GuardedButton({
  disabled,
  tooltip,
  children,
  ...props
}: { disabled: boolean; tooltip: string | null } & React.ComponentProps<typeof Button>) {
  if (disabled && tooltip) {
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <span className="inline-block">
            <Button {...props} disabled className="pointer-events-none opacity-60">
              {children}
            </Button>
          </span>
        </TooltipTrigger>
        <TooltipContent>{tooltip}</TooltipContent>
      </Tooltip>
    );
  }
  return <Button {...props} disabled={disabled}>{children}</Button>;
}

export default function AdminAdminDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { toast } = useToast();
  const { admin: self } = useAdminAuth();
  const { can } = useAdminPermissions();

  const { data: admin, isLoading, isError, refetch } = useAdminAdmin(id);
  const changeRole = useAdminAdminChangeRole(id);
  const deactivate = useAdminAdminDeactivate(id);
  const reactivate = useAdminAdminReactivate(id);
  const resetMfa = useAdminAdminResetMfa(id);

  const [roleDialogOpen, setRoleDialogOpen] = useState(false);
  const [newRole, setNewRole] = useState<AdminRoleName>("SUPPORT");
  const [roleReason, setRoleReason] = useState("");
  const [dialog, setDialog] = useState<"deactivate" | "reactivate" | "reset-mfa" | null>(null);

  const canChangeRole = can("admins", "change_role");
  const canDeactivate = can("admins", "deactivate");
  const canReactivate = can("admins", "reactivate");
  const canResetMfa = can("admins", "reset_mfa");

  if (isLoading) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Admin" description="Loading…" />
        <DetailSkeleton />
      </div>
    );
  }
  if (isError || !admin) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Admin" description="Couldn't load this admin." />
        <ErrorState onRetry={() => refetch()} />
      </div>
    );
  }

  const isSelf = self?.id === admin.id;
  const roleGuardMessage = isSelf
    ? "You can't change your own role."
    : admin.isLastSuperAdmin
      ? "This is the last active Super Admin — promote another admin to Super Admin first."
      : null;
  const deactivateGuardMessage = isSelf
    ? "You can't deactivate your own account."
    : admin.isLastSuperAdmin
      ? "This is the last active Super Admin and can't be deactivated."
      : null;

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

  async function handleChangeRole() {
    if (roleReason.trim().length < 10) return;
    try {
      await changeRole.mutateAsync({ reason: roleReason.trim(), roleName: newRole });
      toast({ title: `Role changed to ${ROLE_LABEL[newRole]}.`, variant: "success" });
      setRoleDialogOpen(false);
      setRoleReason("");
      refetch();
    } catch (err) {
      toast({ title: "That didn't work", description: getErrorMessage(err, ""), variant: "error" });
    }
  }

  const statusMeta = STATUS_META[admin.status];
  const beforeGroups = groupPermissionsByResource(effectivePermissions(admin.roleName));
  const afterGroups = groupPermissionsByResource(effectivePermissions(newRole));

  return (
    <div className="flex flex-col gap-6">
      <Link href="/admin/admins" className="inline-flex w-fit items-center gap-1.5 text-sm text-muted-foreground hover:text-steel-blue dark:text-dark-muted dark:hover:text-sky-accent">
        <ArrowLeft size={14} />
        Back to admins
      </Link>

      <PageHeader title={admin.fullName} description={admin.email}>
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge label={statusMeta.label} className={statusMeta.className} />
          {canChangeRole && (
            <GuardedButton
              size="sm"
              variant="outline"
              disabled={!!roleGuardMessage}
              tooltip={roleGuardMessage}
              onClick={() => { setNewRole(admin.roleName); setRoleDialogOpen(true); }}
            >
              <UserCog size={14} />
              Change role
            </GuardedButton>
          )}
          {admin.status === "active" && canDeactivate && (
            <GuardedButton size="sm" variant="outline" disabled={!!deactivateGuardMessage} tooltip={deactivateGuardMessage} onClick={() => setDialog("deactivate")}>
              <ShieldOff size={14} />
              Deactivate
            </GuardedButton>
          )}
          {admin.status === "deactivated" && canReactivate && (
            <Button size="sm" variant="outline" onClick={() => setDialog("reactivate")}>
              <RotateCcw size={14} />
              Reactivate
            </Button>
          )}
          {admin.status === "active" && admin.mfaEnabled && canResetMfa && (
            <Button size="sm" variant="outline" onClick={() => setDialog("reset-mfa")}>
              <KeyRound size={14} />
              Reset MFA
            </Button>
          )}
        </div>
      </PageHeader>

      {admin.status === "deactivated" && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-400">
          Deactivated on <Timestamp iso={admin.deactivatedAt} />. Reason: {admin.deactivatedReason}
        </div>
      )}
      {admin.isLastSuperAdmin && (
        <div className="rounded-lg border border-marigold/30 bg-marigold-light px-4 py-3 text-sm text-marigold-dark dark:border-marigold/20 dark:bg-marigold/10 dark:text-marigold">
          This is the last active Super Admin. They can&apos;t be demoted or deactivated until another admin is promoted to Super Admin.
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card><CardHeader><CardTitle className="text-xs font-medium text-muted-foreground dark:text-dark-muted">Role</CardTitle></CardHeader><CardContent className="text-xl font-semibold">{ROLE_LABEL[admin.roleName]}</CardContent></Card>
        <Card><CardHeader><CardTitle className="text-xs font-medium text-muted-foreground dark:text-dark-muted">MFA</CardTitle></CardHeader><CardContent className="flex items-center gap-2 text-xl font-semibold">{admin.mfaEnabled ? <ShieldCheck size={20} className="text-emerald-600 dark:text-emerald-400" /> : <ShieldAlert size={20} className="text-marigold-dark dark:text-marigold" />}{admin.mfaEnabled ? "Enabled" : "Not enrolled"}</CardContent></Card>
        <Card><CardHeader><CardTitle className="text-xs font-medium text-muted-foreground dark:text-dark-muted">Last login</CardTitle></CardHeader><CardContent className="text-xl font-semibold"><Timestamp iso={admin.lastLoginAt} /></CardContent></Card>
        <Card><CardHeader><CardTitle className="text-xs font-medium text-muted-foreground dark:text-dark-muted">Created</CardTitle></CardHeader><CardContent className="text-xl font-semibold"><Timestamp iso={admin.createdAt} /></CardContent></Card>
      </div>

      {admin.status === "pending" && (
        <Card>
          <CardHeader><CardTitle>Invite</CardTitle></CardHeader>
          <CardContent className="flex flex-col gap-1 text-sm text-muted-foreground dark:text-dark-muted">
            <p>Invited by {admin.invitedBy} on <Timestamp iso={admin.invitedAt} /></p>
            <p>Expires <Timestamp iso={admin.inviteExpiresAt} /></p>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader><CardTitle>Sessions</CardTitle></CardHeader>
        <CardContent>
          {admin.sessions.length === 0 ? (
            <EmptyState icon={ShieldCheck} title="No active sessions" description="This admin isn't currently signed in anywhere." />
          ) : (
            <div className="flex flex-col gap-2">
              {admin.sessions.map((s) => (
                <div key={s.id} className="flex items-center justify-between rounded-lg border border-border px-3 py-2 text-sm dark:border-dark-border">
                  <div>
                    <p className="font-medium text-charcoal dark:text-dark-text">{s.device ?? "Unknown device"}</p>
                    <p className="text-xs text-muted-foreground dark:text-dark-muted">{s.ipAddress ?? "Unknown IP"}</p>
                  </div>
                  <Timestamp iso={s.lastActiveAt} />
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Recent audit actions</CardTitle></CardHeader>
        <CardContent>
          {admin.recentAuditActions.length === 0 ? (
            <EmptyState icon={ShieldCheck} title="No recent actions" description="Actions this admin takes will show up here." />
          ) : (
            <div className="flex flex-col gap-2">
              {admin.recentAuditActions.map((row) => (
                <div key={row.id} className="flex items-center justify-between text-sm">
                  <span className="text-charcoal dark:text-dark-text">{row.action}</span>
                  <Timestamp iso={row.createdAt} className="text-xs text-muted-foreground dark:text-dark-muted" />
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={roleDialogOpen} onOpenChange={setRoleDialogOpen}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader><DialogTitle>Change role for {admin.fullName}</DialogTitle></DialogHeader>
          <div className="flex flex-col gap-4">
            <div>
              <label htmlFor="change-role-select" className="mb-1.5 block text-xs font-medium text-muted-foreground">New role</label>
              <Select value={newRole} onValueChange={(v) => setNewRole(v as AdminRoleName)}>
                <SelectTrigger id="change-role-select" className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {ROLE_OPTIONS.map((r) => (
                    <SelectItem key={r} value={r}>{ROLE_LABEL[r]}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-[1fr_auto_1fr] items-start gap-3">
              <div className="rounded-lg border border-border bg-muted/30 p-3 dark:border-dark-border">
                <p className="mb-1.5 text-xs font-semibold text-muted-foreground dark:text-dark-muted">Before — {ROLE_LABEL[admin.roleName]}</p>
                <div className="flex flex-col gap-1">
                  {beforeGroups.map((g) => (
                    <p key={g.resource} className="text-xs text-charcoal dark:text-dark-text">
                      <span className="font-medium">{resourceLabel(g.resource)}:</span> {g.actions.map(actionLabel).join(", ")}
                    </p>
                  ))}
                </div>
              </div>
              <ArrowRight size={16} className="mt-3 text-muted-foreground" />
              <div className="rounded-lg border border-border bg-muted/30 p-3 dark:border-dark-border">
                <p className="mb-1.5 text-xs font-semibold text-muted-foreground dark:text-dark-muted">After — {ROLE_LABEL[newRole]}</p>
                <div className="flex flex-col gap-1">
                  {afterGroups.map((g) => (
                    <p key={g.resource} className="text-xs text-charcoal dark:text-dark-text">
                      <span className="font-medium">{resourceLabel(g.resource)}:</span> {g.actions.map(actionLabel).join(", ")}
                    </p>
                  ))}
                </div>
              </div>
            </div>

            <div>
              <label htmlFor="change-role-reason" className="mb-1.5 block text-xs font-medium text-muted-foreground">Reason (required, min 10 characters)</label>
              <Textarea id="change-role-reason" value={roleReason} onChange={(e) => setRoleReason(e.target.value)} rows={3} placeholder="Why is this admin's role changing?" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRoleDialogOpen(false)}>Cancel</Button>
            <Button disabled={roleReason.trim().length < 10} loading={changeRole.isPending} onClick={handleChangeRole}>
              Confirm role change
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ReasonConfirmDialog
        open={dialog === "deactivate"}
        onClose={() => setDialog(null)}
        onConfirm={(reason) => runAction(deactivate, "Admin deactivated.", reason)}
        title="Deactivate this admin?"
        message={`${admin.fullName} will immediately lose access to the admin panel and be signed out everywhere.`}
        confirmLabel="Deactivate"
        loading={deactivate.isPending}
      />
      <ReasonConfirmDialog
        open={dialog === "reactivate"}
        onClose={() => setDialog(null)}
        onConfirm={(reason) => runAction(reactivate, "Admin reactivated. MFA re-enrollment is required at next login.", reason)}
        title="Reactivate this admin?"
        message={`${admin.fullName} will regain access and must re-enroll in MFA at next login.`}
        confirmLabel="Reactivate"
        variant="warning"
        loading={reactivate.isPending}
      />
      <ReasonConfirmDialog
        open={dialog === "reset-mfa"}
        onClose={() => setDialog(null)}
        onConfirm={(reason) => runAction(resetMfa, "MFA reset. This admin must re-enroll at next login.", reason)}
        title="Reset MFA for this admin?"
        message={`${admin.fullName} will be signed out everywhere and must re-enroll in MFA at next login.`}
        confirmLabel="Reset MFA"
        variant="warning"
        loading={resetMfa.isPending}
      />
    </div>
  );
}
