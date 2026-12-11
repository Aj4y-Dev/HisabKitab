"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import { PlusCircle, Users } from "lucide-react";
import PageHeader from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import DataTable, { type DataTableColumn } from "@/components/ui/data-table";
import ConfirmDialog from "@/components/ui/confirm-dialog";
import SuspendedGuard from "@/components/ui/suspended-guard";
import NoViewAccess from "@/components/ui/no-view-access";
import { useToast } from "@/components/ui/toast";
import { usePermissions } from "@/features/permissions/use-permissions";
import { useStaffList, useRemoveStaff, useResendInvite, useInvalidateStaff } from "@/features/staff/hooks";
import InviteDialog from "@/features/staff/components/invite-dialog";
import PermissionsDialog from "@/features/staff/components/permissions-dialog";
import { getErrorMessage } from "@/api/errors";
import type { Staff } from "@/api/generated/models/staff";

const STATUS_LABEL: Record<string, string> = {
  INVITED: "Invited",
  ACTIVE: "Active",
  INACTIVE: "Inactive",
  REMOVED: "Removed",
};
const STATUS_VARIANT: Record<string, "outline" | "success" | "warning" | "destructive"> = {
  INVITED: "warning",
  ACTIVE: "success",
  INACTIVE: "outline",
  REMOVED: "destructive",
};

export default function StaffPage() {
  const { businessId } = useParams<{ businessId: string }>();
  const { toast } = useToast();
  const { can, effective } = usePermissions(businessId);
  const canCreate = can("staff", "create");
  const canEdit = can("staff", "edit");
  const canDelete = can("staff", "delete");
  const canView = !effective || can("staff", "view");

  const { data: staff, isLoading, isError, refetch } = useStaffList(businessId);
  const removeStaff = useRemoveStaff(businessId);
  const resendInvite = useResendInvite(businessId);
  const invalidateStaff = useInvalidateStaff(businessId);

  const [inviteOpen, setInviteOpen] = useState(false);
  const [permissionsTarget, setPermissionsTarget] = useState<Staff | null>(null);
  const [removeTarget, setRemoveTarget] = useState<Staff | null>(null);

  async function handleResend(member: Staff) {
    try {
      await resendInvite.mutateAsync(member.id);
      toast({ title: "Invite resent", variant: "success" });
    } catch (err) {
      toast({ title: getErrorMessage(err, "Couldn't resend invite"), variant: "error" });
    }
  }

  async function handleRemove() {
    if (!removeTarget) return;
    try {
      await removeStaff.mutateAsync(removeTarget.id);
      invalidateStaff();
      toast({ title: "Staff member removed", variant: "success" });
      setRemoveTarget(null);
    } catch (err) {
      toast({ title: getErrorMessage(err, "Couldn't remove staff member"), variant: "error" });
      setRemoveTarget(null);
    }
  }

  const columns: DataTableColumn<Staff>[] = [
    {
      key: "name",
      header: "Name",
      hideable: false,
      cell: (s) => (
        <div>
          <p className="font-medium text-charcoal dark:text-dark-text">{s.name}</p>
          <p className="text-xs text-muted-foreground">{s.email || s.phone || "—"}</p>
        </div>
      ),
    },
    { key: "role", header: "Role", cell: (s) => s.role },
    {
      key: "status",
      header: "Status",
      cell: (s) => <Badge variant={STATUS_VARIANT[s.status] ?? "outline"}>{STATUS_LABEL[s.status] ?? s.status}</Badge>,
    },
    {
      key: "joinedAt",
      header: "Joined",
      cell: (s) => new Date(s.joinedAt).toLocaleDateString("en-US", { day: "numeric", month: "short", year: "numeric" }),
    },
  ];

  if (!canView) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Staff" description="Who has access to this business, and what they can do." />
        <NoViewAccess resource="staff" />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Staff" description="Who has access to this business, and what they can do.">
        {canCreate && (
          <SuspendedGuard>
            <Button onClick={() => setInviteOpen(true)}>
              <PlusCircle size={16} />
              Invite staff
            </Button>
          </SuspendedGuard>
        )}
      </PageHeader>

      <DataTable
        columns={columns}
        data={staff ?? []}
        getRowId={(s) => s.id}
        page={1}
        pageSize={(staff ?? []).length || 1}
        total={(staff ?? []).length}
        onPageChange={() => {}}
        rowActions={(s) => {
          if (s.role === "Owner") return [];
          const actions = [];
          if (s.status === "INVITED") {
            actions.push({ label: "Resend invite", onClick: () => handleResend(s) });
            if (canDelete) actions.push({ label: "Revoke invite", destructive: true, onClick: () => setRemoveTarget(s) });
            return actions;
          }
          if (canEdit) actions.push({ label: "Edit permissions", onClick: () => setPermissionsTarget(s) });
          if (canDelete) actions.push({ label: "Remove", destructive: true, onClick: () => setRemoveTarget(s) });
          return actions;
        }}
        isLoading={isLoading}
        isError={isError}
        onRetry={() => refetch()}
        emptyIcon={Users}
        emptyTitle="No staff yet"
        emptyDescription="Invite your first team member to give them access."
        renderCard={(s) => (
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <p className="font-medium text-charcoal dark:text-dark-text">{s.name}</p>
              <Badge variant={STATUS_VARIANT[s.status] ?? "outline"}>{STATUS_LABEL[s.status] ?? s.status}</Badge>
            </div>
            <p className="text-xs text-muted-foreground">{s.role} · {s.email || s.phone || "—"}</p>
          </div>
        )}
      />

      <InviteDialog businessId={businessId} open={inviteOpen} onOpenChange={setInviteOpen} onSuccess={() => invalidateStaff()} />

      <PermissionsDialog
        businessId={businessId}
        staff={permissionsTarget}
        open={!!permissionsTarget}
        onOpenChange={(o) => !o && setPermissionsTarget(null)}
        onSuccess={() => invalidateStaff()}
      />

      <ConfirmDialog
        open={!!removeTarget}
        onClose={() => setRemoveTarget(null)}
        onConfirm={handleRemove}
        title={removeTarget?.status === "INVITED" ? "Revoke this invite?" : `Remove ${removeTarget?.name}?`}
        message={
          removeTarget?.status === "INVITED"
            ? "They won't be able to accept this invite anymore."
            : "They lose access to this business immediately. This can't be undone."
        }
      />
    </div>
  );
}
