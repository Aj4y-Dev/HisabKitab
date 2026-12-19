/**
 * Single aggregate dashboard endpoint — `GET /families/:id/dashboard?month=`
 * — docs/backend-gaps.md gap #29: no real endpoint exists for this; the
 * contract documented there is exactly the shape built below. One mock
 * route computing everything server-side (instead of the page calling 6+
 * endpoints and reducing client-side) keeps "dashboard and reports agree"
 * trivially true — it's the same computation reports' summary re-derives.
 *
 * `month` is "YYYY-MM" (AD), defaulting to the current month. A child
 * viewer gets a structurally different, much smaller payload
 * (`viewerRole: "child"`) per the spec's "Child view: shows only allowance
 * balance, own goals, and shared goals" — never the full shape with
 * fields merely blanked out, so there's nothing for a child's browser to
 * even receive.
 */
import { http, HttpResponse } from "msw";
import { TENANT_API_BASE } from "./api-base";
import type { RequestHandler } from "msw";
import { getFamilyDataset, type FamilyDataset } from "./family-dataset";
import { getFamilyViewer, visibleIncomes, visibleExpenses, visibleBudgets, visibleBills, visibleLoans, visibleSavingsGoals, visibleAllowances, type FamilyViewer } from "./family-privacy";
import { budgetProgress } from "./handlers-budgets";
import { getScenario } from "./scenario";
import { applySlowScenario, rotatingError } from "./scenario-responses";
import { adToBs } from "@/utils/nepali-date";

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function monthRange(monthParam: string | null): { start: Date; end: Date; prevStart: Date; prevEnd: Date } {
  const now = new Date();
  const [y, m] = monthParam && /^\d{4}-\d{2}$/.test(monthParam) ? monthParam.split("-").map(Number) : [now.getFullYear(), now.getMonth() + 1];
  const start = new Date(y, m - 1, 1);
  const end = new Date(y, m, 1);
  const prevStart = new Date(y, m - 2, 1);
  const prevEnd = start;
  return { start, end, prevStart, prevEnd };
}

function inRange(dateIso: string, start: Date, end: Date): boolean {
  const d = new Date(dateIso);
  return d >= start && d < end;
}

function budgetStatus(percent: number): "green" | "amber" | "red" {
  if (percent > 100) return "red";
  if (percent >= 80) return "amber";
  return "green";
}

function buildChildDashboard(dataset: FamilyDataset, viewer: FamilyViewer) {
  const allowance = visibleAllowances(dataset.allowances, viewer)[0] ?? null;
  const goals = visibleSavingsGoals(dataset.savingsGoals, viewer);
  const ownGoals = goals.filter((g) => g.ownerId === viewer.memberId);
  const sharedGoals = goals.filter((g) => g.ownerId === null);
  const goalSummary = (g: (typeof goals)[number]) => ({
    id: g.id,
    name: g.name,
    targetAmount: g.targetAmount,
    currentBalance: g.currentBalance,
    percent: g.targetAmount > 0 ? round2((g.currentBalance / g.targetAmount) * 100) : 0,
  });
  return {
    viewerRole: "child" as const,
    allowance: allowance ? { amount: allowance.amount, period: allowance.period, spendingLimit: allowance.spendingLimit } : null,
    ownGoals: ownGoals.map(goalSummary),
    sharedGoals: sharedGoals.map(goalSummary),
  };
}

export function familyDashboardHandlers(): RequestHandler[] {
  return [
    http.get(`${TENANT_API_BASE}/families/:familyId/dashboard`, async ({ params, request }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return rotatingError("family-dashboard");
      const familyId = String(params.familyId);
      const dataset = getFamilyDataset(familyId);
      const viewer = getFamilyViewer(dataset);

      if (viewer.role === "child") {
        return HttpResponse.json(buildChildDashboard(dataset, viewer));
      }

      const url = new URL(request.url);
      const { start, end, prevStart, prevEnd } = monthRange(url.searchParams.get("month"));
      const bsLabel = adToBs(start).format("MMMM YYYY");
      const adLabel = start.toLocaleDateString("en-US", { month: "long", year: "numeric" });

      const incomes = visibleIncomes(dataset.incomes, viewer, dataset);
      const expenses = visibleExpenses(dataset.expenses, viewer);
      const budgets = visibleBudgets(dataset.budgets, viewer);
      const bills = visibleBills(dataset.bills, viewer);
      const loans = visibleLoans(dataset.loans, viewer);
      const goals = visibleSavingsGoals(dataset.savingsGoals, viewer);

      const thisMonthIncomes = incomes.filter((i) => inRange(i.date, start, end));
      // "incomeHidden" flags that some of this total is a floor, not exact
      // (another member's income was redacted) — the KPI itself always
      // sums whatever the viewer can actually see, never goes fully null.
      const anyIncomeHidden = thisMonthIncomes.some((i) => i.amountHidden);
      const incomeThisMonth = round2(thisMonthIncomes.reduce((s, i) => s + (i.amount ?? 0), 0));

      const thisMonthExpenses = expenses.filter((e) => inRange(e.date, start, end));
      const lastMonthExpenses = expenses.filter((e) => inRange(e.date, prevStart, prevEnd));
      const expensesThisMonth = round2(thisMonthExpenses.reduce((s, e) => s + e.amount, 0));
      const expensesLastMonth = round2(lastMonthExpenses.reduce((s, e) => s + e.amount, 0));
      const expensesChangePercent = expensesLastMonth > 0 ? round2(((expensesThisMonth - expensesLastMonth) / expensesLastMonth) * 100) : null;

      const savedThisMonth = round2(incomeThisMonth - expensesThisMonth);
      const savingsRatePercent = incomeThisMonth > 0 ? round2((savedThisMonth / incomeThisMonth) * 100) : null;

      const budgetRows = budgets.map((b) => {
        const progress = budgetProgress(b, dataset);
        return { budgetId: b.id, category: b.category || "All categories", memberId: b.memberId, limitAmount: b.limitAmount, spent: progress.spent, percent: progress.percent, status: budgetStatus(progress.percent), daysLeft: progress.daysLeft, pace: progress.pace };
      });
      const budgetLimitTotal = round2(budgetRows.reduce((s, b) => s + b.limitAmount, 0));
      const budgetSpentTotal = round2(budgetRows.reduce((s, b) => s + b.spent, 0));
      const budgetRemaining = round2(budgetLimitTotal - budgetSpentTotal);

      const categoryTotals = (items: typeof thisMonthExpenses) => {
        const totals = new Map<string, number>();
        for (const e of items) totals.set(e.category, round2((totals.get(e.category) ?? 0) + e.amount));
        return totals;
      };
      const thisMonthByCategory = categoryTotals(thisMonthExpenses);
      const lastMonthByCategory = categoryTotals(lastMonthExpenses);
      const spendingByCategory = [...thisMonthByCategory.entries()]
        .map(([category, amount]) => ({
          category,
          amount,
          lastMonthAmount: lastMonthByCategory.get(category) ?? 0,
          budgetLimit: budgets.find((b) => b.category === category && b.memberId === null)?.limitAmount ?? null,
        }))
        .sort((a, b) => b.amount - a.amount);

      const now = new Date();
      const in7Days = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
      const dueSoonBills = bills
        .filter((b) => b.status !== "PAID" && b.status !== "CANCELLED" && new Date(b.dueDate) <= in7Days)
        .map((b) => ({ ...b, isOverdue: b.status === "OVERDUE" || new Date(b.dueDate) < now }))
        .sort((a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime());
      const dueSoonLoanEmis = loans
        .filter((l) => l.status === "ACTIVE" && l.dueDate && new Date(l.dueDate) <= in7Days)
        .map((l) => ({ loanId: l.id, lender: l.lender || l.type, emiAmount: l.emiAmount ?? 0, dueDate: l.dueDate as string }))
        .sort((a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime());

      const savingsGoalsTop3 = [...goals]
        .filter((g) => g.status === "ACTIVE")
        .sort((a, b) => (b.currentBalance / Math.max(1, b.targetAmount)) - (a.currentBalance / Math.max(1, a.targetAmount)))
        .slice(0, 3)
        .map((g) => ({ id: g.id, name: g.name, targetAmount: g.targetAmount, currentBalance: g.currentBalance, percent: g.targetAmount > 0 ? round2((g.currentBalance / g.targetAmount) * 100) : 0 }));

      const recentTransactions = [
        ...thisMonthIncomes.map((i) => ({ type: "income" as const, id: i.id, date: i.date, amount: i.amount, amountHidden: i.amountHidden, label: i.category, memberId: i.memberId })),
        ...thisMonthExpenses.map((e) => ({ type: "expense" as const, id: e.id, date: e.date, amount: e.amount, amountHidden: false, label: e.category, memberId: e.memberId })),
      ]
        .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
        .slice(0, 8)
        .map((t) => ({ ...t, memberName: dataset.members.find((m) => m.id === t.memberId)?.name ?? "Shared" }));

      const insights: string[] = [];
      for (const row of spendingByCategory) {
        if (row.lastMonthAmount > 0) {
          const changePct = round2(((row.amount - row.lastMonthAmount) / row.lastMonthAmount) * 100);
          if (Math.abs(changePct) >= 15) {
            insights.push(`${row.category} is ${Math.abs(changePct)}% ${changePct > 0 ? "higher" : "lower"} than last month.`);
          }
        }
        if (insights.length >= 2) break;
      }

      const hasAnyData = dataset.members.length > 1 || dataset.incomes.length > 0 || dataset.budgets.length > 0 || dataset.bills.length > 0 || dataset.savingsGoals.length > 0;
      const setupChecklist = hasAnyData
        ? null
        : {
            hasMembers: dataset.members.length > 1,
            hasIncome: dataset.incomes.length > 0,
            hasBudget: dataset.budgets.length > 0,
            hasBills: dataset.bills.length > 0,
            hasGoal: dataset.savingsGoals.length > 0,
          };

      return HttpResponse.json({
        viewerRole: viewer.role,
        month: `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, "0")}`,
        monthLabelBs: bsLabel,
        monthLabelAd: adLabel,
        kpis: {
          incomeThisMonth,
          incomeHidden: anyIncomeHidden,
          expensesThisMonth,
          expensesChangePercent,
          savedThisMonth,
          savingsRatePercent,
          budgetRemaining,
          budgetLimitTotal,
        },
        spendingByCategory,
        dueSoon: { bills: dueSoonBills, loanEmis: dueSoonLoanEmis },
        budgetHealth: budgetRows,
        savingsGoalsTop3,
        recentTransactions,
        insights: insights.slice(0, 2),
        setupChecklist,
      });
    }),
  ];
}
