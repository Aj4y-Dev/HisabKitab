"use client";

/**
 * Page pattern: detail-with-ledger, same shape as the loan detail page —
 * a progress header plus a contributions list, with add/remove actions
 * and a status changer in the header.
 */
import { useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Plus, Target, X } from "lucide-react";
import PageHeader from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import EmptyState from "@/components/ui/empty-state";
import ConfirmDialog from "@/components/ui/confirm-dialog";
import DetailSkeleton from "@/components/ui/skeleton-detail";
import { useToast } from "@/components/ui/toast";
import {
  useFamilySavingsGoal,
  useUpdateFamilySavingsGoalStatus,
  useAddGoalContribution,
  useRemoveGoalContribution,
  useInvalidateFamilySavingsGoals,
} from "@/features/family-savings-goals/hooks";
import { useFamilyMembers } from "@/features/family-members/hooks";
import ContributionDialog from "@/features/family-savings-goals/components/contribution-dialog";
import { formatMoney } from "@/utils/format";
import type { GoalContribution } from "@/api/generated/models/goalContribution";
import type { SavingsGoal } from "@/api/generated/models/savingsGoal";

export default function SavingsGoalDetailPage() {
  const { familyId, id } = useParams<{ familyId: string; id: string }>();
  const { toast } = useToast();
  const { data: goal, isLoading } = useFamilySavingsGoal(familyId, id);
  const { data: members } = useFamilyMembers(familyId);
  const updateStatus = useUpdateFamilySavingsGoalStatus(familyId);
  const addContribution = useAddGoalContribution();
  const removeContribution = useRemoveGoalContribution();
  const invalidate = useInvalidateFamilySavingsGoals(familyId);

  const [contribOpen, setContribOpen] = useState(false);
  const [removeTarget, setRemoveTarget] = useState<GoalContribution | null>(null);

  function memberName(memberId: string) {
    return members?.find((m) => m.id === memberId)?.name ?? "Unknown";
  }

  async function handleStatusChange(status: SavingsGoal["status"]) {
    await updateStatus.mutateAsync({ id, status });
    invalidate();
    toast({ title: "Status updated", variant: "success" });
  }
  async function handleAddContribution(data: Parameters<typeof addContribution.mutateAsync>[0]["data"]) {
    await addContribution.mutateAsync({ goalId: id, data });
    invalidate();
    toast({ title: "Contribution added", variant: "success" });
    setContribOpen(false);
  }
  async function handleRemoveContribution() {
    if (!removeTarget) return;
    await removeContribution.mutateAsync({ goalId: id, id: removeTarget.id });
    invalidate();
    toast({ title: "Contribution removed", description: "The balance has been reversed.", variant: "success" });
    setRemoveTarget(null);
  }

  if (isLoading || !goal) return <DetailSkeleton />;

  const percent = goal.targetAmount > 0 ? Math.min(100, Math.round((goal.currentBalance / goal.targetAmount) * 100)) : 0;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link href={`/dashboard/f/${familyId}/savings-goals`} className="mb-2 flex items-center gap-1 text-sm text-muted-foreground hover:text-steel-blue dark:hover:text-sky-accent">
          <ArrowLeft size={14} /> Back to savings goals
        </Link>
        <PageHeader title={goal.name} description={goal.type}>
          <div className="flex items-center gap-2">
            <Select value={goal.status} onValueChange={(v) => handleStatusChange(v as SavingsGoal["status"])}>
              <SelectTrigger className="w-36"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="ACTIVE">Active</SelectItem>
                <SelectItem value="PAUSED">Paused</SelectItem>
                <SelectItem value="COMPLETED">Completed</SelectItem>
                <SelectItem value="CANCELLED">Cancelled</SelectItem>
              </SelectContent>
            </Select>
            <Button onClick={() => setContribOpen(true)}><Plus size={16} />Add contribution</Button>
          </div>
        </PageHeader>
      </div>

      <Card>
        <CardContent className="flex flex-col gap-4">
          <div>
            <div className="mb-1.5 flex items-center justify-between text-sm">
              <span className="font-medium text-charcoal dark:text-dark-text">{formatMoney(goal.currentBalance)}</span>
              <span className="text-muted-foreground">{percent}% of {formatMoney(goal.targetAmount)}</span>
            </div>
            <Progress value={percent} indicatorClassName="bg-steel-blue dark:bg-sky-accent" />
          </div>
          <p className="text-sm text-muted-foreground">Expected by {new Date(goal.expectedDate).toLocaleDateString("en-US", { day: "numeric", month: "short", year: "numeric" })}</p>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="flex flex-col gap-3">
          <p className="text-sm font-semibold text-charcoal dark:text-dark-text">Contributions</p>
          {goal.contributions.length === 0 ? (
            <EmptyState icon={Target} title="No contributions yet" />
          ) : (
            goal.contributions.map((c) => (
              <div key={c.id} className="flex items-center justify-between border-b border-border py-2 text-sm last:border-0 dark:border-dark-border">
                <div>
                  <p className="font-medium text-charcoal dark:text-dark-text">{memberName(c.memberId)}</p>
                  <p className="text-xs text-muted-foreground">{new Date(c.date).toLocaleDateString("en-US", { day: "numeric", month: "short", year: "numeric" })}</p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-semibold">{formatMoney(c.amount)}</span>
                  <Button variant="ghost" size="icon-sm" onClick={() => setRemoveTarget(c)} aria-label="Remove contribution">
                    <X size={14} />
                  </Button>
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      <ContributionDialog
        open={contribOpen}
        members={members ?? []}
        isSubmitting={addContribution.isPending}
        onClose={() => setContribOpen(false)}
        onSubmit={handleAddContribution}
      />

      <ConfirmDialog
        open={!!removeTarget}
        onClose={() => setRemoveTarget(null)}
        onConfirm={handleRemoveContribution}
        title="Remove this contribution?"
        message="The goal's balance will be reduced by this amount."
        confirmLabel="Remove"
      />
    </div>
  );
}
