"use client";

import { useState } from "react";
import { Store, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import ConfirmDialog from "@/components/ui/confirm-dialog";
import { useToast } from "@/components/ui/toast";
import { useBusinessControllerFindAll } from "@/api/generated/businesses/businesses";
import { useFamilyControllerFindAll } from "@/api/generated/families/families";
import { useLeaveWorkspace } from "@/features/workspaces/hooks";
import { useQueryClient } from "@tanstack/react-query";
import { getErrorMessage } from "@/api/errors";
import SettingsSection from "@/features/settings/components/SettingsSection";
import type { WorkspaceMyRole } from "@/api/manual-types";
import type { Business } from "@/api/generated/models/business";
import type { Family } from "@/api/generated/models/family";
import type { WorkspaceType } from "@/lib/workspace-context";

function WorkspaceRow({ type, id, name, role }: { type: WorkspaceType; id: string; name: string; role: WorkspaceMyRole["myRole"] }) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const leave = useLeaveWorkspace(type, id);
  const Icon = type === "business" ? Store : Users;

  async function handleConfirm() {
    try {
      await leave.mutateAsync();
      toast({ title: `You've left ${name}`, variant: "success" });
      void queryClient.invalidateQueries({ queryKey: type === "business" ? ["/businesses"] : ["/families"] });
    } catch (err) {
      toast({ title: "Couldn't leave workspace", description: getErrorMessage(err, ""), variant: "error" });
    }
  }

  return (
    <div className="flex items-center justify-between gap-3 border-b border-border p-4 last:border-0 dark:border-dark-border">
      <div className="flex min-w-0 items-center gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-muted">
          <Icon size={16} className="text-muted-foreground" />
        </div>
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-charcoal dark:text-dark-text">{name}</p>
          <p className="text-xs capitalize text-muted-foreground">{type}</p>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <Badge variant={role === "Owner" ? "success" : "secondary"}>{role}</Badge>
        {role !== "Owner" && (
          <Button variant="outline" size="sm" loading={leave.isPending} onClick={() => setConfirmOpen(true)}>
            Leave
          </Button>
        )}
      </div>
      <ConfirmDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={handleConfirm}
        title={`Leave ${name}?`}
        message="You'll lose access to this workspace. An owner can re-invite you later."
        confirmLabel="Leave workspace"
        variant="danger"
      />
    </div>
  );
}

export default function MyWorkspacesSection() {
  const { data: businesses } = useBusinessControllerFindAll();
  const { data: families } = useFamilyControllerFindAll();

  const businessRows = (businesses as (Business & WorkspaceMyRole)[] | undefined) ?? [];
  const familyRows = (families as (Family & WorkspaceMyRole)[] | undefined) ?? [];

  if (businessRows.length === 0 && familyRows.length === 0) return null;

  return (
    <SettingsSection title="My workspaces" description="Every business and family workspace you belong to.">
      {businessRows.map((b) => <WorkspaceRow key={b.id} type="business" id={b.id} name={b.name} role={b.myRole} />)}
      {familyRows.map((f) => <WorkspaceRow key={f.id} type="family" id={f.id} name={f.name} role={f.myRole} />)}
    </SettingsSection>
  );
}
