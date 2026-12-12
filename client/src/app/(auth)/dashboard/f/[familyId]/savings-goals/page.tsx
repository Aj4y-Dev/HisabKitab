"use client";

/**
 * Page pattern: card grid, one card per goal — a progress ring/bar plus
 * "monthly needed" context reads better as a card than a table row, same
 * reasoning as Budgets and Members. Visible to every role (admin/adult
 * see all goals; a child sees only shared goals + their own, already
 * filtered server-side).
 */
import { useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { Plus, Target } from "lucide-react";
import PageHeader from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import EmptyState from "@/components/ui/empty-state";
import StatusBadge from "@/components/ui/status-badge";
import { useToast } from "@/components/ui/toast";
import { useFamilySavingsGoals, useCreateFamilySavingsGoal, useInvalidateFamilySavingsGoals } from "@/features/family-savings-goals/hooks";
import { useFamilyMembers } from "@/features/family-members/hooks";
import GoalForm from "@/features/family-savings-goals/components/goal-form";
import { formatMoney } from "@/utils/format";
import type { SavingsGoal } from "@/api/generated/models/savingsGoal";

const STATUS_LABEL: Record<SavingsGoal["status"], string> = {
  ACTIVE: "Active",
  COMPLETED: "Completed",
  PAUSED: "Paused",
  CANCELLED: "Cancelled",
};

function monthlyNeeded(target: number, current: number, expectedDate: string): number | null {
  const remaining = target - current;
  if (remaining <= 0) return 0;
  const months = Math.max(1, Math.ceil((new Date(expectedDate).getTime() - Date.now()) / (30 * 24 * 60 * 60 * 1000)));
  return Math.round(remaining / months);
}

export default function SavingsGoalsPage() {
  const { familyId } = useParams<{ familyId: string }>();
  const { toast } = useToast();
  const { data: goals, isLoading } = useFamilySavingsGoals(familyId);
  const { data: members } = useFamilyMembers(familyId);
  const createGoal = useCreateFamilySavingsGoal(familyId);
  const invalidate = useInvalidateFamilySavingsGoals(familyId);

  const [dialog, setDialog] = useState(false);

  function ownerName(ownerId: string | null) {
    if (!ownerId) return "Shared family goal";
    return members?.find((m) => m.id === ownerId)?.name ?? "Unknown";
  }

  async function handleCreate(values: Parameters<typeof createGoal.mutateAsync>[0]) {
    await createGoal.mutateAsync(values);
    invalidate();
    toast({ title: "Goal created", variant: "success" });
    setDialog(false);
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Savings Goals" description="What this family is saving toward.">
        <Button onClick={() => setDialog(true)}>
          <Plus size={16} />
          New goal
        </Button>
      </PageHeader>

      {isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => <div key={i} className="h-48 animate-pulse rounded-xl bg-muted" />)}
        </div>
      ) : !goals || goals.length === 0 ? (
        <EmptyState icon={Target} title="No savings goals yet" description="Create a goal — Dashain fund, a house, an emergency fund." />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {goals.map((goal) => {
            const percent = goal.targetAmount > 0 ? Math.min(100, Math.round((goal.currentBalance / goal.targetAmount) * 100)) : 0;
            const needed = monthlyNeeded(goal.targetAmount, goal.currentBalance, goal.expectedDate);
            return (
              <Link key={goal.id} href={`/dashboard/f/${familyId}/savings-goals/${goal.id}`} className="block">
              <Card className="transition-shadow hover:shadow-md">
                <CardContent className="flex flex-col gap-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold text-charcoal dark:text-dark-text">{goal.name}</p>
                      <p className="text-xs text-muted-foreground">{goal.type} · {ownerName(goal.ownerId)}</p>
                    </div>
                    <StatusBadge
                      label={STATUS_LABEL[goal.status]}
                      className={
                        goal.status === "COMPLETED" ? "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400"
                        : goal.status === "PAUSED" ? "bg-marigold-light text-marigold-dark dark:bg-marigold/20 dark:text-marigold"
                        : goal.status === "CANCELLED" ? "bg-muted text-muted-foreground"
                        : "bg-pale-blue-grey text-steel-blue dark:bg-dark-surface-2 dark:text-sky-accent"
                      }
                    />
                  </div>
                  <div>
                    <div className="mb-1.5 flex items-center justify-between text-sm">
                      <span className="font-medium text-charcoal dark:text-dark-text">{formatMoney(goal.currentBalance)}</span>
                      <span className="text-muted-foreground">{percent}% of {formatMoney(goal.targetAmount)}</span>
                    </div>
                    <Progress value={percent} indicatorClassName="bg-steel-blue dark:bg-sky-accent" />
                  </div>
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>By {new Date(goal.expectedDate).toLocaleDateString("en-US", { month: "short", year: "numeric" })}</span>
                    {goal.status === "ACTIVE" && needed !== null && <span>{needed > 0 ? `${formatMoney(needed)}/mo needed` : "On track"}</span>}
                  </div>
                </CardContent>
              </Card>
              </Link>
            );
          })}
        </div>
      )}

      <Dialog open={dialog} onOpenChange={setDialog}>
        <DialogContent>
          <DialogHeader><DialogTitle>New savings goal</DialogTitle></DialogHeader>
          <GoalForm members={members ?? []} isSubmitting={createGoal.isPending} onCancel={() => setDialog(false)} onSubmit={handleCreate} />
        </DialogContent>
      </Dialog>
    </div>
  );
}
