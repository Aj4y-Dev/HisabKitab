"use client";

/**
 * Page pattern: single aggregate dashboard — KPI row, a 2/3+1/3 main row
 * (category spending + "due soon"), then a 3-up bottom row (budget
 * health, top savings goals, recent transactions). Same overall shape as
 * a business Overview page, but every number here comes from one mock
 * endpoint (handlers-family-dashboard.ts) rather than being composed
 * client-side from several — mirrors how the real backend would need a
 * dedicated aggregate for this to be fast (docs/backend-gaps.md gap #29).
 *
 * A child viewer gets a structurally different, much smaller dashboard
 * (allowance balance + own/shared goals only) — the server sends a
 * different response shape entirely for that role, not the same shape
 * with fields blanked out.
 */
import { useState } from "react";
import { useParams, useRouter } from "next/navigation";
import {
  ChevronLeft,
  ChevronRight,
  Wallet2,
  Receipt,
  PiggyBank,
  Target,
  PlusCircle,
  CircleDollarSign,
  Landmark,
  HandCoins,
  CheckCircle2,
  Users,
  AlertCircle,
} from "lucide-react";
import PageHeader from "@/components/ui/page-header";
import { usePageTitle } from "@/lib/use-page-title";
import StatCard from "@/components/ui/stat-card";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import EmptyState from "@/components/ui/empty-state";
import StatusBadge from "@/components/ui/status-badge";
import { useToast } from "@/components/ui/toast";
import { useFamilyDashboard, useInvalidateFamilyDashboard } from "@/features/family-dashboard/hooks";
import { useFamilyMembers } from "@/features/family-members/hooks";
import { useCreateFamilyExpense, useInvalidateFamilyExpenses } from "@/features/family-expenses/hooks";
import { useCreateFamilyIncome, useInvalidateFamilyIncome } from "@/features/family-income/hooks";
import { useMarkFamilyBillPaid, useInvalidateFamilyBills } from "@/features/family-bills/hooks";
import ExpenseForm from "@/features/family-expenses/components/expense-form";
import IncomeForm from "@/features/family-income/components/income-form";
import MarkPaidDialog from "@/features/family-bills/components/mark-paid-dialog";
import { formatMoney } from "@/utils/format";
import type { Bill } from "@/api/generated/models/bill";

function monthParam(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function budgetBarColor(status: "green" | "amber" | "red") {
  if (status === "red") return "bg-red-500";
  if (status === "amber") return "bg-marigold";
  return "bg-emerald-500";
}

export default function FamilyDashboardPage() {
  usePageTitle("Overview");
  const { familyId } = useParams<{ familyId: string }>();
  const router = useRouter();
  const { toast } = useToast();
  const [monthCursor, setMonthCursor] = useState(new Date());
  const [vsLastMonth, setVsLastMonth] = useState(false);
  const [showAllCategories, setShowAllCategories] = useState(false);
  const [expenseDialogOpen, setExpenseDialogOpen] = useState(false);
  const [incomeDialogOpen, setIncomeDialogOpen] = useState(false);
  const [payTarget, setPayTarget] = useState<Bill | null>(null);

  const { data: dashboard, isLoading } = useFamilyDashboard(familyId, monthParam(monthCursor));
  const { data: members } = useFamilyMembers(familyId);
  const invalidateDashboard = useInvalidateFamilyDashboard(familyId);
  const createExpense = useCreateFamilyExpense(familyId);
  const invalidateExpenses = useInvalidateFamilyExpenses(familyId);
  const createIncome = useCreateFamilyIncome(familyId);
  const invalidateIncome = useInvalidateFamilyIncome(familyId);
  const markPaid = useMarkFamilyBillPaid(familyId);
  const invalidateBills = useInvalidateFamilyBills(familyId);

  function memberName(id: string | null) {
    if (!id) return "Shared";
    return members?.find((m) => m.id === id)?.name ?? "Unknown";
  }

  async function handleAddExpense(values: Parameters<typeof createExpense.mutateAsync>[0]) {
    await createExpense.mutateAsync(values);
    invalidateExpenses();
    invalidateDashboard();
    toast({ title: "Expense logged", variant: "success" });
    setExpenseDialogOpen(false);
  }
  async function handleAddIncome(values: Parameters<typeof createIncome.mutateAsync>[0], recurring: boolean) {
    await createIncome.mutateAsync(values);
    invalidateIncome();
    invalidateDashboard();
    toast({ title: "Income logged", variant: "success" });
    void recurring;
    setIncomeDialogOpen(false);
  }
  async function handleMarkPaid(data: Parameters<typeof markPaid.mutateAsync>[0]["data"]) {
    if (!payTarget) return;
    await markPaid.mutateAsync({ id: payTarget.id, data });
    invalidateBills();
    invalidateDashboard();
    toast({ title: "Bill marked paid", variant: "success" });
    setPayTarget(null);
  }

  if (isLoading || !dashboard) {
    return (
      <div className="flex flex-col gap-6">
        <div className="h-10 w-64 animate-pulse rounded-lg bg-muted" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => <div key={i} className="h-24 animate-pulse rounded-xl bg-muted" />)}
        </div>
      </div>
    );
  }

  if (dashboard.viewerRole === "child") {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="My Overview" description="Your allowance and your savings goals." />
        <div className="grid gap-4 sm:grid-cols-2">
          <Card>
            <CardContent className="flex flex-col items-center gap-1 py-8 text-center">
              <p className="text-xs text-muted-foreground">Allowance balance</p>
              <p className="text-3xl font-bold text-charcoal dark:text-dark-text">{dashboard.allowance ? formatMoney(dashboard.allowance.amount) : "—"}</p>
              {dashboard.allowance && <p className="text-xs text-muted-foreground">{dashboard.allowance.period.toLowerCase()}</p>}
            </CardContent>
          </Card>
        </div>
        <Card>
          <CardHeader><CardTitle>My goals</CardTitle></CardHeader>
          <CardContent className="flex flex-col gap-3">
            {dashboard.ownGoals.length === 0 ? <p className="text-sm text-muted-foreground">No goals of your own yet.</p> : dashboard.ownGoals.map((g) => (
              <div key={g.id}>
                <div className="mb-1 flex items-center justify-between text-sm"><span className="font-medium">{g.name}</span><span className="text-muted-foreground">{g.percent}%</span></div>
                <Progress value={Math.min(100, g.percent)} aria-label={`${g.name}: ${g.percent}% saved`} />
              </div>
            ))}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Family goals</CardTitle></CardHeader>
          <CardContent className="flex flex-col gap-3">
            {dashboard.sharedGoals.length === 0 ? <p className="text-sm text-muted-foreground">No shared goals yet.</p> : dashboard.sharedGoals.map((g) => (
              <div key={g.id}>
                <div className="mb-1 flex items-center justify-between text-sm"><span className="font-medium">{g.name}</span><span className="text-muted-foreground">{g.percent}%</span></div>
                <Progress value={Math.min(100, g.percent)} aria-label={`${g.name}: ${g.percent}% saved`} />
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    );
  }

  const d = dashboard;
  const now = new Date();
  const isCurrentMonth = monthParam(monthCursor) === monthParam(now);

  return (
    <div className="flex flex-col gap-6 pb-16 md:pb-0">
      <PageHeader title="Overview" description="">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 rounded-lg border border-border p-1 dark:border-dark-border">
            <Button variant="ghost" size="icon-sm" onClick={() => setMonthCursor((m) => new Date(m.getFullYear(), m.getMonth() - 1, 1))} aria-label="Previous month"><ChevronLeft size={14} /></Button>
            <div className="px-2 text-center">
              <p className="text-sm font-medium text-charcoal dark:text-dark-text">{d.monthLabelBs} BS</p>
              <p className="text-[11px] text-muted-foreground">{d.monthLabelAd}</p>
            </div>
            <Button variant="ghost" size="icon-sm" onClick={() => setMonthCursor((m) => new Date(m.getFullYear(), m.getMonth() + 1, 1))} aria-label="Next month" disabled={isCurrentMonth}><ChevronRight size={14} /></Button>
          </div>
          <Button onClick={() => setExpenseDialogOpen(true)} className="hidden md:flex">
            <PlusCircle size={16} />
            Add expense
          </Button>
        </div>
      </PageHeader>

      {d.setupChecklist && (
        <Card>
          <CardHeader><CardTitle>Get set up</CardTitle></CardHeader>
          <CardContent className="flex flex-col gap-2">
            {[
              { done: d.setupChecklist.hasMembers, label: "Add family members", href: `/dashboard/f/${familyId}/members` },
              { done: d.setupChecklist.hasIncome, label: "Add this month's income", href: `/dashboard/f/${familyId}/income` },
              { done: d.setupChecklist.hasBudget, label: "Set a budget", href: `/dashboard/f/${familyId}/budgets` },
              { done: d.setupChecklist.hasBills, label: "Add recurring bills", href: `/dashboard/f/${familyId}/bills` },
              { done: d.setupChecklist.hasGoal, label: "Create a savings goal", href: `/dashboard/f/${familyId}/savings-goals` },
            ].map((item) => (
              <button key={item.label} onClick={() => router.push(item.href)} className="flex items-center gap-2 text-left text-sm hover:text-steel-blue dark:hover:text-sky-accent">
                <CheckCircle2 size={16} className={item.done ? "text-emerald-500" : "text-muted-foreground/40"} />
                <span className={item.done ? "text-muted-foreground line-through" : "text-charcoal dark:text-dark-text"}>{item.label}</span>
              </button>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Phase 7 spec: "Mobile: KPIs 2x2" — grid-cols-2 from the base
          breakpoint (not sm:, which doesn't apply until 640px and would
          stack these 1-up through the whole phone width range). */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard
          label="Income this month"
          value={d.kpis.incomeHidden ? `${formatMoney(d.kpis.incomeThisMonth)}+` : formatMoney(d.kpis.incomeThisMonth)}
          icon={Wallet2}
          tone="green"
        />
        <StatCard
          label="Expenses this month"
          value={formatMoney(d.kpis.expensesThisMonth)}
          icon={Receipt}
          tone={d.kpis.expensesChangePercent != null && d.kpis.expensesChangePercent > 0 ? "marigold" : "blue"}
          change={d.kpis.expensesChangePercent != null ? `${d.kpis.expensesChangePercent > 0 ? "+" : ""}${d.kpis.expensesChangePercent}% vs last month` : undefined}
          trend={d.kpis.expensesChangePercent != null ? (d.kpis.expensesChangePercent > 0 ? "down" : "up") : undefined}
        />
        <StatCard
          label="Saved this month"
          value={formatMoney(d.kpis.savedThisMonth)}
          icon={PiggyBank}
          tone={d.kpis.savedThisMonth >= 0 ? "green" : "red"}
          change={d.kpis.savingsRatePercent != null ? `${d.kpis.savingsRatePercent}% savings rate` : undefined}
        />
        <StatCard
          label="Budget remaining"
          value={formatMoney(d.kpis.budgetRemaining)}
          icon={Target}
          tone={d.kpis.budgetRemaining < 0 ? "red" : "blue"}
          alert={d.kpis.budgetRemaining < 0}
        />
      </div>

      {d.insights.length > 0 && (
        <div className="flex flex-col gap-1">
          {d.insights.map((line, i) => (
            <p key={i} className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <AlertCircle size={12} className="shrink-0" />
              {line}
            </p>
          ))}
        </div>
      )}

      {/* Phase 7 spec: "Mobile: ... Due soon first" — order-2/order-1 flips
          the stacking order below lg without touching the lg:col-span-2 +
          side-by-side layout at desktop width. */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="order-2 lg:order-1 lg:col-span-2">
          <CardHeader className="flex items-center justify-between">
            <CardTitle>Spending by category</CardTitle>
            <label className="flex items-center gap-2 text-xs text-muted-foreground">
              vs last month
              <Switch checked={vsLastMonth} onCheckedChange={setVsLastMonth} />
            </label>
          </CardHeader>
          <CardContent>
            {d.spendingByCategory.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">No spending yet this month.</p>
            ) : (
              <div className="flex flex-col gap-3">
                {[...d.spendingByCategory]
                  .sort((a, b) => b.amount - a.amount)
                  .slice(0, showAllCategories ? undefined : 6)
                  .map((row) => {
                    const max = Math.max(...d.spendingByCategory.map((r) => Math.max(r.amount, r.lastMonthAmount, r.budgetLimit ?? 0)), 1);
                    const widthPct = (row.amount / max) * 100;
                    const lastWidthPct = (row.lastMonthAmount / max) * 100;
                    const limitPct = row.budgetLimit != null ? (row.budgetLimit / max) * 100 : null;
                    return (
                      <div key={row.category}>
                        <div className="mb-1 flex items-center justify-between text-xs">
                          <span className="font-medium text-charcoal dark:text-dark-text">{row.category}</span>
                          <span className="text-muted-foreground">
                            {formatMoney(row.amount)}
                            {row.budgetLimit != null && <span className="ml-1 text-[11px]">(limit {formatMoney(row.budgetLimit)})</span>}
                          </span>
                        </div>
                        <div className="relative h-5 w-full overflow-hidden rounded bg-muted">
                          {vsLastMonth && <div className="absolute inset-y-0 left-0 rounded bg-muted-foreground/20" style={{ width: `${lastWidthPct}%` }} />}
                          <div className="absolute inset-y-0 left-0 rounded bg-steel-blue dark:bg-sky-accent" style={{ width: `${widthPct}%` }} />
                          {limitPct != null && (
                            <div
                              className="absolute inset-y-0 w-0.5 bg-red-500"
                              style={{ left: `${limitPct}%` }}
                              role="img"
                              aria-label={`Budget limit: ${formatMoney(row.budgetLimit ?? 0)}`}
                            />
                          )}
                        </div>
                      </div>
                    );
                  })}
                {d.spendingByCategory.length > 6 && (
                  <button
                    onClick={() => setShowAllCategories((v) => !v)}
                    className="self-start text-xs font-medium text-steel-blue hover:underline dark:text-sky-accent"
                  >
                    {showAllCategories ? "Show less" : `Show all ${d.spendingByCategory.length} categories`}
                  </button>
                )}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="order-1 lg:order-2">
          <CardHeader><CardTitle>Due soon</CardTitle></CardHeader>
          <CardContent className="flex flex-col gap-3">
            {d.dueSoon.bills.length === 0 && d.dueSoon.loanEmis.length === 0 ? (
              <EmptyState icon={Landmark} title="Nothing due this week" />
            ) : (
              <>
                {d.dueSoon.bills.map((b) => (
                  <div key={b.id} className="flex items-center justify-between gap-2">
                    <div>
                      <p className={`flex items-center gap-1.5 text-sm font-medium ${b.isOverdue ? "text-red-600 dark:text-red-400" : "text-charcoal dark:text-dark-text"}`}>
                        {b.name}
                        {b.isOverdue && <StatusBadge label="Overdue" variant="danger" />}
                      </p>
                      <p className="text-xs text-muted-foreground">Due {new Date(b.dueDate).toLocaleDateString("en-US", { day: "numeric", month: "short" })} · {formatMoney(b.amount)}</p>
                    </div>
                    <Button size="sm" variant="outline" onClick={() => setPayTarget(b)}>Mark paid</Button>
                  </div>
                ))}
                {d.dueSoon.loanEmis.map((l) => (
                  <div key={l.loanId} className="flex items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-medium text-charcoal dark:text-dark-text">{l.lender} EMI</p>
                      <p className="text-xs text-muted-foreground">Due {new Date(l.dueDate).toLocaleDateString("en-US", { day: "numeric", month: "short" })} · {formatMoney(l.emiAmount)}</p>
                    </div>
                    <HandCoins size={16} className="text-muted-foreground" />
                  </div>
                ))}
              </>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader><CardTitle>Budget health</CardTitle></CardHeader>
          <CardContent className="flex flex-col gap-3">
            {d.budgetHealth.length === 0 ? <p className="text-sm text-muted-foreground">No budgets set.</p> : d.budgetHealth.map((b) => (
              <div key={b.budgetId}>
                <div className="mb-1 flex items-center justify-between text-xs">
                  <span className="font-medium text-charcoal dark:text-dark-text">{b.category}</span>
                  <span className="text-muted-foreground">{Math.round(b.percent)}%</span>
                </div>
                <Progress value={Math.min(100, b.percent)} indicatorClassName={budgetBarColor(b.status)} aria-label={`${b.category} budget: ${Math.round(b.percent)}% used`} />
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Savings goals</CardTitle></CardHeader>
          <CardContent className="flex flex-col gap-3">
            {d.savingsGoalsTop3.length === 0 ? <p className="text-sm text-muted-foreground">No goals yet.</p> : d.savingsGoalsTop3.map((g) => (
              <div key={g.id}>
                <div className="mb-1 flex items-center justify-between text-xs">
                  <span className="font-medium text-charcoal dark:text-dark-text">{g.name}</span>
                  <span className="text-muted-foreground">{g.percent}%</span>
                </div>
                <Progress value={Math.min(100, g.percent)} indicatorClassName="bg-steel-blue dark:bg-sky-accent" aria-label={`${g.name}: ${g.percent}% saved`} />
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Recent transactions</CardTitle></CardHeader>
          <CardContent className="flex flex-col gap-2">
            {d.recentTransactions.length === 0 ? (
              <EmptyState icon={CircleDollarSign} title="No transactions yet" />
            ) : (
              d.recentTransactions.map((t) => (
                <div key={`${t.type}-${t.id}`} className="flex items-center justify-between gap-2 text-sm">
                  <div className="flex items-center gap-2">
                    <StatusBadge
                      label={t.type === "income" ? "In" : "Out"}
                      variant={t.type === "income" ? "success" : "info"}
                    />
                    <div>
                      <p className="font-medium text-charcoal dark:text-dark-text">{t.label}</p>
                      <p className="text-xs text-muted-foreground">{memberName(t.memberId)} · {new Date(t.date).toLocaleDateString("en-US", { day: "numeric", month: "short" })}</p>
                    </div>
                  </div>
                  <span className="font-semibold">{t.amountHidden ? "Hidden" : formatMoney(t.amount ?? 0)}</span>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      <div className="flex flex-wrap items-center gap-2 border-t border-border pt-4 dark:border-dark-border">
        <span className="flex items-center gap-1 text-xs font-medium text-muted-foreground"><Users size={12} /> Quick actions:</span>
        <Button size="sm" variant="outline" onClick={() => setExpenseDialogOpen(true)}>Add expense</Button>
        <Button size="sm" variant="outline" onClick={() => setIncomeDialogOpen(true)}>Add income</Button>
        <Button size="sm" variant="outline" onClick={() => router.push(`/dashboard/f/${familyId}/bills`)}>Pay bill</Button>
        <Button size="sm" variant="outline" onClick={() => router.push(`/dashboard/f/${familyId}/savings-goals`)}>Add contribution</Button>
      </div>

      <Button onClick={() => setExpenseDialogOpen(true)} className="fixed bottom-6 right-6 z-40 rounded-full shadow-lg md:hidden" size="lg">
        <PlusCircle size={18} />
        Add expense
      </Button>

      <Dialog open={expenseDialogOpen} onOpenChange={setExpenseDialogOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Add expense</DialogTitle></DialogHeader>
          <ExpenseForm members={members ?? []} isSubmitting={createExpense.isPending} onCancel={() => setExpenseDialogOpen(false)} onSubmit={handleAddExpense} />
        </DialogContent>
      </Dialog>

      <Dialog open={incomeDialogOpen} onOpenChange={setIncomeDialogOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Add income</DialogTitle></DialogHeader>
          <IncomeForm members={members ?? []} isSubmitting={createIncome.isPending} onCancel={() => setIncomeDialogOpen(false)} onSubmit={handleAddIncome} />
        </DialogContent>
      </Dialog>

      <MarkPaidDialog bill={payTarget} members={members ?? []} isSubmitting={markPaid.isPending} onClose={() => setPayTarget(null)} onSubmit={handleMarkPaid} />
    </div>
  );
}
