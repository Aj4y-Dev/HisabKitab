"use client";

/**
 * Page pattern: card grid (not a DataTable) — members are a small,
 * glanceable set (typically under 10), and each card needs room for
 * avatar initials, relationship, role, linked-account badge, and income
 * all at once, which reads better as a grid than dense table rows. Same
 * pattern as a staff/team page would use when the list is this short.
 */
import { useState } from "react";
import { useParams } from "next/navigation";
import { Plus, Mail, UserX, Send, Users } from "lucide-react";
import PageHeader from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Card, CardContent } from "@/components/ui/card";
import StatusBadge from "@/components/ui/status-badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import ConfirmDialog from "@/components/ui/confirm-dialog";
import EmptyState from "@/components/ui/empty-state";
import { useToast } from "@/components/ui/toast";
import {
  useFamilyMembers,
  useCreateFamilyMember,
  useUpdateFamilyMember,
  useRemoveFamilyMember,
  useInviteFamilyMember,
  useInvalidateFamilyMembers,
  type FamilyMemberWithVisibility,
} from "@/features/family-members/hooks";
import MemberForm from "@/features/family-members/components/member-form";
import { MEMBER_RELATIONSHIP_LABELS, MEMBER_ROLE_LABELS } from "@/features/family/constants";
import { formatMoney } from "@/utils/format";

function initials(name: string): string {
  const parts = name.trim().split(/\s+/);
  return (parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "");
}

const ROLE_BADGE: Record<string, string> = {
  admin: "bg-marigold-light text-marigold-dark dark:bg-marigold/20 dark:text-marigold",
  adult: "bg-pale-blue-grey text-steel-blue dark:bg-dark-surface-2 dark:text-sky-accent",
  child: "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400",
};

export default function MembersPage() {
  const { familyId } = useParams<{ familyId: string }>();
  const { toast } = useToast();
  const { data: members, isLoading } = useFamilyMembers(familyId);
  const createMember = useCreateFamilyMember(familyId);
  const updateMember = useUpdateFamilyMember(familyId);
  const removeMember = useRemoveFamilyMember(familyId);
  const inviteMember = useInviteFamilyMember(familyId);
  const invalidate = useInvalidateFamilyMembers(familyId);

  const [dialog, setDialog] = useState<"create" | FamilyMemberWithVisibility | null>(null);
  const [removeTarget, setRemoveTarget] = useState<FamilyMemberWithVisibility | null>(null);

  const activeMembers = (members ?? []).filter((m) => m.status !== "former");

  async function handleCreate(values: Parameters<typeof createMember.mutateAsync>[0]) {
    await createMember.mutateAsync(values);
    invalidate();
    toast({ title: "Member added", variant: "success" });
    setDialog(null);
  }
  async function handleUpdate(id: string, values: Parameters<typeof updateMember.mutateAsync>[0]["data"]) {
    await updateMember.mutateAsync({ id, data: values });
    invalidate();
    toast({ title: "Member updated", variant: "success" });
    setDialog(null);
  }
  async function handleRemove() {
    if (!removeTarget) return;
    await removeMember.mutateAsync(removeTarget.id);
    invalidate();
    toast({ title: "Member removed", description: "Their past records are kept, marked as a former member.", variant: "success" });
    setRemoveTarget(null);
  }
  async function handleInvite(member: FamilyMemberWithVisibility) {
    try {
      await inviteMember.mutateAsync(member.id);
      toast({ title: "Invite sent", variant: "success" });
    } catch {
      toast({ title: "Add an email or phone number before inviting.", variant: "error" });
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Members" description="Who's part of this family workspace, and their role.">
        <Button onClick={() => setDialog("create")}>
          <Plus size={16} />
          Add member
        </Button>
      </PageHeader>

      {isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => <div key={i} className="h-40 animate-pulse rounded-xl bg-muted" />)}
        </div>
      ) : activeMembers.length === 0 ? (
        <EmptyState icon={Users} title="No members yet" description="Add the people in this family to get started." />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {activeMembers.map((member) => (
            <Card key={member.id}>
              <CardContent className="flex flex-col gap-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <Avatar size="lg">
                      <AvatarFallback className="bg-steel-blue/10 font-semibold text-steel-blue dark:bg-sky-accent/15 dark:text-sky-accent">
                        {initials(member.name)}
                      </AvatarFallback>
                    </Avatar>
                    <div>
                      <p className="font-semibold text-charcoal dark:text-dark-text">{member.name}</p>
                      <p className="text-xs text-muted-foreground">{MEMBER_RELATIONSHIP_LABELS[member.relationship as keyof typeof MEMBER_RELATIONSHIP_LABELS] ?? member.relationship}</p>
                    </div>
                  </div>
                  <StatusBadge label={MEMBER_ROLE_LABELS[member.role as keyof typeof MEMBER_ROLE_LABELS] ?? member.role} className={ROLE_BADGE[member.role] ?? ROLE_BADGE.adult} />
                </div>

                <div className="flex flex-wrap items-center gap-2 text-xs">
                  {member.account_id ? (
                    <StatusBadge label="Linked account" className="bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400" />
                  ) : (
                    <StatusBadge label="No login" className="bg-muted text-muted-foreground" />
                  )}
                </div>

                <div className="flex items-center justify-between border-t border-border pt-3 text-sm dark:border-dark-border">
                  <span className="text-muted-foreground">Monthly income</span>
                  <span className="font-semibold text-charcoal dark:text-dark-text">
                    {member.incomeHidden ? "Hidden by privacy settings" : formatMoney(member.monthly_income)}
                  </span>
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <Button variant="outline" size="sm" className="flex-1" onClick={() => setDialog(member)}>
                    Edit
                  </Button>
                  {!member.account_id && (
                    <Button variant="outline" size="sm" onClick={() => handleInvite(member)} title="Invite to link account" aria-label={`Invite ${member.name} to link account`}>
                      <Send size={14} />
                    </Button>
                  )}
                  <Button variant="outline" size="icon-sm" onClick={() => setRemoveTarget(member)} aria-label={`Remove ${member.name}`}>
                    <UserX size={14} />
                  </Button>
                </div>
                {(member.email || member.phone) && (
                  <p className="flex items-center gap-1 text-xs text-muted-foreground">
                    <Mail size={12} /> {member.email || member.phone}
                  </p>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={dialog !== null} onOpenChange={(o) => !o && setDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{dialog === "create" ? "Add member" : "Edit member"}</DialogTitle>
          </DialogHeader>
          <MemberForm
            member={dialog && dialog !== "create" ? dialog : undefined}
            isSubmitting={createMember.isPending || updateMember.isPending}
            onCancel={() => setDialog(null)}
            onSubmit={(values) => (dialog && dialog !== "create" ? handleUpdate(dialog.id, values) : handleCreate(values))}
          />
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!removeTarget}
        onClose={() => setRemoveTarget(null)}
        onConfirm={handleRemove}
        title={`Remove ${removeTarget?.name}?`}
        message="Their past income, expense, and other records stay — they'll just be marked as a former member."
        confirmLabel="Remove"
      />
    </div>
  );
}
