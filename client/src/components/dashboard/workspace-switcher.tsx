"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronsUpDown, LogOut, Plus, Store, Users } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Badge } from "@/components/ui/badge";
import ConfirmDialog from "@/components/ui/confirm-dialog";
import { useToast } from "@/components/ui/toast";
import { useBusinessControllerFindAll } from "@/api/generated/businesses/businesses";
import { useFamilyControllerFindAll } from "@/api/generated/families/families";
import { useWorkspace, type ActiveWorkspace } from "@/lib/workspace-context";
import { useLeaveWorkspace } from "@/features/workspaces/hooks";
import { getErrorMessage } from "@/api/errors";
import type { WorkspaceMyRole } from "@/api/manual-types";
import type { Business } from "@/api/generated/models/business";
import type { Family } from "@/api/generated/models/family";

function LeaveWorkspaceItem({ workspace, onLeft }: { workspace: ActiveWorkspace; onLeft: () => void }) {
  const { toast } = useToast();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const leave = useLeaveWorkspace(workspace.type, workspace.id);

  async function handleConfirm() {
    try {
      await leave.mutateAsync();
      toast({ title: `You've left ${workspace.name}`, variant: "success" });
      onLeft();
    } catch (err) {
      toast({ title: "Couldn't leave workspace", description: getErrorMessage(err, ""), variant: "error" });
    }
  }

  return (
    <>
      <DropdownMenuItem
        variant="destructive"
        onSelect={(e) => {
          e.preventDefault();
          setConfirmOpen(true);
        }}
      >
        <LogOut size={14} />
        Leave {workspace.name}
      </DropdownMenuItem>
      <ConfirmDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={handleConfirm}
        title={`Leave ${workspace.name}?`}
        message="You'll lose access to this workspace. An owner can re-invite you later."
        confirmLabel="Leave workspace"
        variant="danger"
      />
    </>
  );
}

export default function WorkspaceSwitcher() {
  const router = useRouter();
  const { activeWorkspace, setActiveWorkspace } = useWorkspace();
  const { data: businesses } = useBusinessControllerFindAll();
  const { data: families } = useFamilyControllerFindAll();

  const hasAnyWorkspace = (businesses?.length ?? 0) + (families?.length ?? 0) > 0;
  if (!hasAnyWorkspace && !activeWorkspace) return null;

  const ActiveIcon = activeWorkspace?.type === "family" ? Users : Store;
  const activeBusiness = (businesses as (Business & WorkspaceMyRole)[] | undefined)?.find((b) => b.id === activeWorkspace?.id);
  const activeFamily = (families as (Family & WorkspaceMyRole)[] | undefined)?.find((f) => f.id === activeWorkspace?.id);
  const activeRole = activeWorkspace?.type === "business" ? activeBusiness?.myRole : activeFamily?.myRole;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          className="flex min-w-0 items-center gap-2 rounded-lg border border-border bg-transparent px-3 py-2 text-sm font-medium text-charcoal transition-colors hover:bg-pale-blue-grey dark:border-dark-border dark:text-dark-text dark:hover:bg-dark-surface-2 max-w-28 sm:max-w-48"
          aria-label="Switch workspace"
        >
          <ActiveIcon size={16} className="shrink-0 text-steel-blue dark:text-sky-accent" />
          <span className="min-w-0 truncate">{activeWorkspace?.name ?? "Select workspace"}</span>
          <ChevronsUpDown size={14} className="shrink-0 text-muted-foreground dark:text-dark-muted" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-64">
        {!!businesses?.length && (
          <>
            <DropdownMenuLabel>Businesses</DropdownMenuLabel>
            {(businesses as (Business & WorkspaceMyRole)[]).map((b) => {
              const role = b.myRole;
              return (
                <DropdownMenuItem
                  key={b.id}
                  onClick={() => {
                    setActiveWorkspace({ type: "business", id: b.id, name: b.name });
                    router.push(`/dashboard/b/${b.id}`);
                  }}
                >
                  <Store size={16} className="text-steel-blue dark:text-sky-accent" />
                  <span className="min-w-0 flex-1 truncate">{b.name}</span>
                  {role && role !== "Owner" && (
                    <Badge variant="secondary" className="shrink-0 text-[10px]">{role}</Badge>
                  )}
                </DropdownMenuItem>
              );
            })}
          </>
        )}
        {!!families?.length && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuLabel>Families</DropdownMenuLabel>
            {(families as (Family & WorkspaceMyRole)[]).map((f) => {
              const role = f.myRole;
              return (
                <DropdownMenuItem
                  key={f.id}
                  onClick={() => {
                    setActiveWorkspace({ type: "family", id: f.id, name: f.name });
                    router.push(`/dashboard/f/${f.id}`);
                  }}
                >
                  <Users size={16} className="text-steel-blue dark:text-sky-accent" />
                  <span className="min-w-0 flex-1 truncate">{f.name}</span>
                  {role && role !== "Owner" && (
                    <Badge variant="secondary" className="shrink-0 text-[10px]">{role}</Badge>
                  )}
                </DropdownMenuItem>
              );
            })}
          </>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => router.push("/onboarding/create-workspace")}>
          <Plus size={16} />
          Create new workspace
        </DropdownMenuItem>
        {activeWorkspace && activeRole && activeRole !== "Owner" && (
          <LeaveWorkspaceItem workspace={activeWorkspace} onLeft={() => router.push("/dashboard")} />
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
