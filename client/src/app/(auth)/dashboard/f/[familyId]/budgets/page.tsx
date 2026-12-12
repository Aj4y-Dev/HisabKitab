"use client";

/**
 * Page pattern: card grid, one card per budget — each needs a progress
 * bar, days-left, and an on-pace/over-pace indicator all visible at a
 * glance, which a table row can't comfortably hold (same reasoning as
 * the business Suppliers-with-balance cards, not a dense list).
 */
import { useState } from "react";
import { useParams } from "next/navigation";
import { Plus, Copy, PiggyBank, TrendingUp, TrendingDown } from "lucide-react";
import PageHeader from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import ConfirmDialog from "@/components/ui/confirm-dialog";
import EmptyState from "@/components/ui/empty-state";
import StatusBadge from "@/components/ui/status-badge";
import { useToast } from "@/components/ui/toast";
import {
  useFamilyBudgets,
  useFamilyBudgetsProgress,
  useCreateFamilyBudget,
  useUpdateFamilyBudget,
  useDeleteFamilyBudget,
  useCopyLastMonthBudgets,
  useInvalidateFamilyBudgets,
} from "@/features/family-budgets/hooks";
import { useFamilyMembers } from "@/features/family-members/hooks";
import BudgetForm from "@/features/family-budgets/components/budget-form";
import { formatMoney } from "@/utils/format";
import type { Budget } from "@/api/generated/models/budget";

const PERIOD_LABEL: Record<Budget["period"], string> = { WEEKLY: "Weekly", MONTHLY: "Monthly", YEARLY: "Yearly" };

function barColor(percent: number) {
  if (percent > 100) return "bg-red-500";
  if (percent >= 80) return "bg-marigold";
  return "bg-emerald-500";
}

export default function BudgetsPage() {
  const { familyId } = useParams<{ familyId: string }>();
  const { toast } = useToast();
  const { data: budgets, isLoading } = useFamilyBudgets(familyId);
  const { data: members } = useFamilyMembers(familyId);
  const progressQueries = useFamilyBudgetsProgress(familyId, (budgets ?? []).map((b) => b.id));

  const createBudget = useCreateFamilyBudget(familyId);
  const updateBudget = useUpdateFamilyBudget(familyId);
  const deleteBudget = useDeleteFamilyBudget(familyId);
  const copyLastMonth = useCopyLastMonthBudgets(familyId);
  const invalidate = useInvalidateFamilyBudgets(familyId);

  const [dialog, setDialog] = useState<"create" | Budget | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Budget | null>(null);

  function memberName(id: string | null) {
    if (!id) return "Whole family";
    return members?.find((m) => m.id === id)?.name ?? "Unknown";
  }

  async function handleCreate(values: Parameters<typeof createBudget.mutateAsync>[0]) {
    await createBudget.mutateAsync(values);
    invalidate();
    toast({ title: "Budget created", variant: "success" });
    setDialog(null);
  }
  async function handleUpdate(id: string, values: Parameters<typeof createBudget.mutateAsync>[0]) {
    await updateBudget.mutateAsync({ id, data: values });
    invalidate();
    toast({ title: "Budget updated", variant: "success" });
    setDialog(null);
  }
  async function handleDelete() {
    if (!deleteTarget) return;
    await deleteBudget.mutateAsync(deleteTarget.id);
    invalidate();
    toast({ title: "Budget deleted", variant: "success" });
    setDeleteTarget(null);
  }
  async function handleCopyLastMonth() {
    const created = await copyLastMonth.mutateAsync();
    invalidate();
    toast({ title: created.length > 0 ? `Copied ${created.length} budget${created.length === 1 ? "" : "s"}` : "Nothing to copy — this month already has budgets set.", variant: created.length > 0 ? "success" : "info" });
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Budgets" description="Spending limits by category, and how close you are to them.">
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={handleCopyLastMonth} loading={copyLastMonth.isPending}>
            <Copy size={16} />
            Copy last month
          </Button>
          <Button onClick={() => setDialog("create")}>
            <Plus size={16} />
            New budget
          </Button>
        </div>
      </PageHeader>

      {isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => <div key={i} className="h-44 animate-pulse rounded-xl bg-muted" />)}
        </div>
      ) : !budgets || budgets.length === 0 ? (
        <EmptyState icon={PiggyBank} title="No budgets yet" description="Set a limit for a category to track spending against it." />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {budgets.map((budget, idx) => {
            const progress = progressQueries[idx]?.data;
            const percent = progress?.percent ?? 0;
            return (
              <Card key={budget.id}>
                <CardContent className="flex flex-col gap-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold text-charcoal dark:text-dark-text">{budget.category || "All categories"}</p>
                      <p className="text-xs text-muted-foreground">{memberName(budget.memberId)} · {PERIOD_LABEL[budget.period]}</p>
                    </div>
                    {progress && (
                      <StatusBadge
                        label={progress.pace === "over_pace" ? "Over pace" : "On pace"}
                        className={progress.pace === "over_pace" ? "bg-red-50 text-red-600 dark:bg-red-500/15 dark:text-red-400" : "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400"}
                      />
                    )}
                  </div>

                  <div>
                    <div className="mb-1.5 flex items-center justify-between text-sm">
                      <span className="font-medium text-charcoal dark:text-dark-text">{formatMoney(progress?.spent ?? 0)}</span>
                      <span className="text-muted-foreground">of {formatMoney(budget.limitAmount)}</span>
                    </div>
                    <Progress value={Math.min(100, percent)} indicatorClassName={barColor(percent)} />
                  </div>

                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span className="flex items-center gap-1">
                      {progress?.pace === "over_pace" ? <TrendingUp size={12} className="text-red-500" /> : <TrendingDown size={12} className="text-emerald-500" />}
                      {Math.round(percent)}% used
                    </span>
                    <span>{progress?.daysLeft ?? "—"} days left</span>
                  </div>

                  <div className="flex items-center gap-2 pt-1">
                    <Button variant="outline" size="sm" className="flex-1" onClick={() => setDialog(budget)}>Edit</Button>
                    <Button variant="outline" size="sm" onClick={() => setDeleteTarget(budget)}>Delete</Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <Dialog open={dialog !== null} onOpenChange={(o) => !o && setDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{dialog === "create" ? "New budget" : "Edit budget"}</DialogTitle>
          </DialogHeader>
          <BudgetForm
            members={members ?? []}
            budget={dialog && dialog !== "create" ? dialog : undefined}
            isSubmitting={createBudget.isPending || updateBudget.isPending}
            onCancel={() => setDialog(null)}
            onSubmit={(values) => (dialog && dialog !== "create" ? handleUpdate(dialog.id, values) : handleCreate(values))}
          />
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Delete this budget?"
        message="This can't be undone."
      />
    </div>
  );
}
