"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ShieldCheck, UserPlus, Download } from "lucide-react";
import PageHeader from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import SearchInput from "@/components/ui/search-input";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import DataTable, { type DataTableColumn, type DataTableSort } from "@/components/ui/data-table";
import StatusBadge from "@/components/ui/status-badge";
import NoViewAccess from "@/components/ui/no-view-access";
import ReasonConfirmDialog from "@/components/admin/reason-confirm-dialog";
import Timestamp from "@/components/admin/timestamp";
import { useToast } from "@/components/ui/toast";
import { useAdminPermissions } from "@/features/admin-permissions/use-admin-permissions";
import { effectivePermissions, groupPermissionsByResource, resourceLabel, actionLabel } from "@/features/admin-permissions/matrix";
import {
  useAdminAdminsList,
  useAdminAdminInvite,
  useAdminAdminResendInvite,
  useAdminAdminRevokeInvite,
} from "@/features/admin-admins/hooks";
import type { AdminAdminRow, AdminAdminRowStatus, AdminRoleName } from "@/api/admin-types";
import { getErrorMessage } from "@/api/errors";
import { buildCsv, downloadCsv } from "@/utils/csv";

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

const PAGE_SIZE = 25;

export default function AdminAdminsPage() {
  const router = useRouter();
  const { toast } = useToast();
  const { can } = useAdminPermissions();
  const canView = can("admins", "list");
  const canInvite = can("admins", "invite");

  const [q, setQ] = useState("");
  const [role, setRole] = useState<string>("all");
  const [status, setStatus] = useState<string>("all");
  const [sort, setSort] = useState<DataTableSort | null>({ key: "createdAt", direction: "desc" });
  const [page, setPage] = useState(1);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [revokeTarget, setRevokeTarget] = useState<AdminAdminRow | null>(null);

  const { data, isLoading, isError, refetch } = useAdminAdminsList({
    page,
    limit: PAGE_SIZE,
    q: q || undefined,
    role: role === "all" ? undefined : role,
    status: status === "all" ? undefined : status,
  });
  const resendInvite = useAdminAdminResendInvite();
  const revokeInvite = useAdminAdminRevokeInvite();

  if (!canView) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Admins" description="Other HisabKitab platform admins." />
        <NoViewAccess resource="admins" />
      </div>
    );
  }

  async function handleResend(admin: AdminAdminRow) {
    try {
      await resendInvite.mutateAsync(admin.id);
      toast({ title: `Invite re-sent to ${admin.email}.`, variant: "success" });
      refetch();
    } catch (err) {
      toast({ title: "That didn't work", description: getErrorMessage(err, ""), variant: "error" });
    }
  }

  function handleExport() {
    const rows = data?.data ?? [];
    if (!rows.length) return;
    const csv = buildCsv(rows, [
      { header: "Full name", value: (a) => a.fullName },
      { header: "Email", value: (a) => a.email },
      { header: "Role", value: (a) => ROLE_LABEL[a.roleName] },
      { header: "Status", value: (a) => STATUS_META[a.status].label },
      { header: "MFA enabled", value: (a) => (a.mfaEnabled ? "Yes" : "No") },
      { header: "Last login at", value: (a) => a.lastLoginAt ?? "" },
      { header: "Created at", value: (a) => a.createdAt },
    ]);
    downloadCsv(`admins-page-${page}.csv`, csv);
  }

  const columns: DataTableColumn<AdminAdminRow>[] = [
    {
      key: "fullName",
      header: "Admin",
      sortable: true,
      hideable: false,
      cell: (a) => (
        <button onClick={() => router.push(`/admin/admins/${a.id}`)} className="block text-left hover:text-steel-blue dark:hover:text-sky-accent">
          <p className="font-medium text-charcoal dark:text-dark-text">{a.fullName}</p>
          <p className="text-xs text-muted-foreground dark:text-dark-muted">{a.email}</p>
        </button>
      ),
    },
    { key: "roleName", header: "Role", sortable: true, cell: (a) => ROLE_LABEL[a.roleName] },
    { key: "status", header: "Status", sortable: true, cell: (a) => <StatusBadge label={STATUS_META[a.status].label} className={STATUS_META[a.status].className} /> },
    { key: "mfaEnabled", header: "MFA", cell: (a) => (a.mfaEnabled ? <ShieldCheck size={16} className="text-emerald-600 dark:text-emerald-400" /> : <span className="text-xs text-muted-foreground">Off</span>) },
    { key: "lastLoginAt", header: "Last login", sortable: true, cell: (a) => <Timestamp iso={a.lastLoginAt} /> },
    { key: "createdAt", header: "Created", sortable: true, cell: (a) => <Timestamp iso={a.createdAt} /> },
  ];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Admins" description="Other HisabKitab platform admins.">
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={handleExport} disabled={!data?.data.length}>
            <Download size={14} />
            Export CSV
          </Button>
          {canInvite && (
            <Button onClick={() => setInviteOpen(true)}>
              <UserPlus size={14} />
              Invite admin
            </Button>
          )}
        </div>
      </PageHeader>

      <div className="flex flex-wrap items-center gap-3">
        <SearchInput value={q} onChange={(v) => { setQ(v); setPage(1); }} placeholder="Search by name or email..." />
        <Select value={role} onValueChange={(v) => { setRole(v); setPage(1); }}>
          <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All roles</SelectItem>
            {ROLE_OPTIONS.map((r) => (
              <SelectItem key={r} value={r}>{ROLE_LABEL[r]}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={status} onValueChange={(v) => { setStatus(v); setPage(1); }}>
          <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            <SelectItem value="active">Active</SelectItem>
            <SelectItem value="pending">Invited</SelectItem>
            <SelectItem value="deactivated">Deactivated</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <DataTable
        columns={columns}
        data={data?.data ?? []}
        getRowId={(a) => a.id}
        sort={sort}
        onSortChange={setSort}
        page={page}
        pageSize={PAGE_SIZE}
        total={data?.meta.total ?? 0}
        onPageChange={setPage}
        rowActions={(row) =>
          row.status === "pending" && canInvite
            ? [
                { label: "Resend invite", onClick: handleResend },
                { label: "Revoke invite", onClick: setRevokeTarget, destructive: true },
              ]
            : [{ label: "View", onClick: (r) => router.push(`/admin/admins/${r.id}`) }]
        }
        isLoading={isLoading}
        isError={isError}
        onRetry={() => refetch()}
        emptyIcon={ShieldCheck}
        emptyTitle="No admins found"
        emptyDescription={q || role !== "all" || status !== "all" ? "Try changing your filters." : undefined}
      />

      {canInvite && inviteOpen && <InviteAdminDialog onClose={() => setInviteOpen(false)} />}

      {revokeTarget && (
        <ReasonConfirmDialog
          open
          onClose={() => setRevokeTarget(null)}
          onConfirm={async (reason) => {
            try {
              await revokeInvite.mutateAsync({ id: revokeTarget.id, reason });
              toast({ title: `Invite for ${revokeTarget.email} revoked.`, variant: "success" });
              setRevokeTarget(null);
            } catch (err) {
              toast({ title: "That didn't work", description: getErrorMessage(err, ""), variant: "error" });
            }
          }}
          title="Revoke this invite?"
          message={`${revokeTarget.email} won't be able to accept this invite anymore.`}
          confirmLabel="Revoke invite"
          loading={revokeInvite.isPending}
        />
      )}
    </div>
  );
}

function InviteAdminDialog({ onClose }: { onClose: () => void }) {
  const { toast } = useToast();
  const invite = useAdminAdminInvite();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<AdminRoleName>("SUPPORT");

  async function handleInvite() {
    if (!email.trim()) return;
    try {
      await invite.mutateAsync({ email: email.trim(), role });
      toast({ title: `Invite sent to ${email.trim()}.`, variant: "success" });
      onClose();
    } catch (err) {
      toast({ title: "Couldn't send this invite", description: getErrorMessage(err, ""), variant: "error" });
    }
  }

  const permissionGroups = groupPermissionsByResource(effectivePermissions(role));

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader><DialogTitle>Invite an admin</DialogTitle></DialogHeader>
        <div className="flex flex-col gap-4">
          <div>
            <label htmlFor="invite-email" className="mb-1.5 block text-xs font-medium text-muted-foreground">Email</label>
            <Input id="invite-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@hisabkitab.app" />
          </div>
          <div>
            <label htmlFor="invite-role" className="mb-1.5 block text-xs font-medium text-muted-foreground">Role</label>
            <Select value={role} onValueChange={(v) => setRole(v as AdminRoleName)}>
              <SelectTrigger id="invite-role"><SelectValue /></SelectTrigger>
              <SelectContent>
                {ROLE_OPTIONS.map((r) => (
                  <SelectItem key={r} value={r}>{ROLE_LABEL[r]}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="rounded-lg border border-border bg-muted/30 p-3 dark:border-dark-border">
            <p className="mb-2 text-xs font-semibold text-muted-foreground dark:text-dark-muted">This role will be able to:</p>
            <div className="flex flex-col gap-1.5">
              {permissionGroups.map((g) => (
                <p key={g.resource} className="text-xs text-charcoal dark:text-dark-text">
                  <span className="font-medium">{resourceLabel(g.resource)}:</span> {g.actions.map(actionLabel).join(", ")}
                </p>
              ))}
            </div>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button disabled={!email.trim()} loading={invite.isPending} onClick={handleInvite}>
            Send invite
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
