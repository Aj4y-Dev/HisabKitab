/**
 * Family reports aggregate — no real endpoint exists for this (new gap,
 * see docs/backend-gaps.md). One response for every tab, computed from
 * the same dataset backing the dashboard (handlers-family-dashboard.ts)
 * and budgets (handlers-budgets.ts) so every tab agrees with those other
 * pages by construction, same "single endpoint" rule used on the
 * business side's reportsHandlers.
 *
 * Feature-gated client-side only (reports_enabled, same as the business
 * Reports page) — this mock always returns data regardless of plan.
 * Child viewers get privacy-filtered figures the same way every other
 * family income endpoint does (another member's income redacted/hidden
 * under PRIVATE, never a raw number).
 */
import { http, HttpResponse } from "msw";
import { TENANT_API_BASE } from "./api-base";
import type { RequestHandler } from "msw";
import { getFamilyDataset } from "./family-dataset";
import { getFamilyViewer, visibleIncomes, visibleExpenses, visibleBudgets, visibleLoans } from "./family-privacy";
import { computeBudgetSpent } from "./handlers-budgets";
import { getScenario } from "./scenario";
import { applySlowScenario, rotatingError } from "./scenario-responses";

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function monthKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function lastNMonths(n: number): Date[] {
  const now = new Date();
  const months: Date[] = [];
  for (let i = n - 1; i >= 0; i--) months.push(new Date(now.getFullYear(), now.getMonth() - i, 1));
  return months;
}

export function familyReportsHandlers(): RequestHandler[] {
  return [
    http.get(`${TENANT_API_BASE}/families/:familyId/reports`, async ({ params }) => {
      await applySlowScenario();
      const scenario = getScenario();
      if (scenario === "errors") return rotatingError("family-reports");
      const dataset = getFamilyDataset(String(params.familyId));
      const viewer = getFamilyViewer(dataset);

      const incomes = visibleIncomes(dataset.incomes, viewer, dataset);
      const expenses = visibleExpenses(dataset.expenses, viewer);
      const budgets = visibleBudgets(dataset.budgets, viewer);
      const loans = visibleLoans(dataset.loans, viewer);
      const months = lastNMonths(12);

      // --- Monthly summary: income/expenses/savings for each of the last 12 months ---
      const monthlySummary = months.map((m) => {
        const start = m;
        const end = new Date(m.getFullYear(), m.getMonth() + 1, 1);
        const inMonth = (iso: string) => {
          const d = new Date(iso);
          return d >= start && d < end;
        };
        const income = round2(incomes.filter((i) => inMonth(i.date)).reduce((s, i) => s + (i.amount ?? 0), 0));
        const expensesTotal = round2(expenses.filter((e) => inMonth(e.date)).reduce((s, e) => s + e.amount, 0));
        return { month: monthKey(m), income, expenses: expensesTotal, savings: round2(income - expensesTotal) };
      });

      // --- Income by member and source ---
      const incomeByMemberAndSource = dataset.members.map((member) => {
        const memberIncomes = incomes.filter((i) => i.memberId === member.id);
        const hidden = memberIncomes.length > 0 && memberIncomes.every((i) => i.amountHidden);
        const sourceTotals = new Map<string, number>();
        for (const i of memberIncomes) {
          if (i.amountHidden) continue;
          sourceTotals.set(i.source || i.category, round2((sourceTotals.get(i.source || i.category) ?? 0) + (i.amount ?? 0)));
        }
        const bySource = [...sourceTotals.entries()].map(([source, total]) => ({ source, total })).sort((a, b) => b.total - a.total);
        return { memberId: member.id, memberName: member.name, bySource, total: hidden ? null : round2(bySource.reduce((s, b) => s + b.total, 0)), hidden };
      });

      // --- Expenses by category, with a month-over-month comparison ---
      const thisMonth = months[months.length - 1];
      const lastMonth = months[months.length - 2] ?? thisMonth;
      const catTotalsFor = (m: Date) => {
        const start = m;
        const end = new Date(m.getFullYear(), m.getMonth() + 1, 1);
        const totals = new Map<string, number>();
        for (const e of expenses) {
          const d = new Date(e.date);
          if (d < start || d >= end) continue;
          totals.set(e.category, round2((totals.get(e.category) ?? 0) + e.amount));
        }
        return totals;
      };
      const thisMonthCats = catTotalsFor(thisMonth);
      const lastMonthCats = catTotalsFor(lastMonth);
      const allCats = new Set([...thisMonthCats.keys(), ...lastMonthCats.keys()]);
      const expensesByCategory = [...allCats]
        .map((category) => ({ category, total: thisMonthCats.get(category) ?? 0, lastMonthTotal: lastMonthCats.get(category) ?? 0 }))
        .sort((a, b) => b.total - a.total);

      // --- Budget performance: limit vs actual per month, per budget ---
      const budgetPerformance = budgets.map((budget) => ({
        budgetId: budget.id,
        category: budget.category || "All categories",
        limitAmount: budget.limitAmount,
        months: months.map((m) => {
          const start = m;
          const end = new Date(m.getFullYear(), m.getMonth() + 1, 1);
          const actual = round2(
            expenses
              .filter((e) => {
                const d = new Date(e.date);
                if (d < start || d >= end) return false;
                if (budget.category && e.category !== budget.category) return false;
                if (budget.memberId && e.memberId !== budget.memberId) return false;
                return true;
              })
              .reduce((s, e) => s + e.amount, 0),
          );
          return { month: monthKey(m), limit: budget.limitAmount, actual };
        }),
        currentSpent: computeBudgetSpent(budget, dataset),
      }));

      // --- Debt overview: remaining balance over time, backed out from the
      // current remaining + EMI (an approximation — no historical ledger
      // is stored, only the current snapshot). ---
      const debtOverview = loans.map((loan) => ({
        loanId: loan.id,
        lender: loan.lender || loan.type,
        type: loan.type,
        remainingOverTime: months.map((m, idx) => {
          const monthsAgo = months.length - 1 - idx;
          const estimated = loan.status === "CLOSED" ? Math.max(0, loan.remaining) : round2(loan.remaining + (loan.emiAmount ?? 0) * monthsAgo);
          return { month: monthKey(m), remaining: Math.min(loan.principal, estimated) };
        }),
      }));
      const totalDebtRemaining = round2(loans.reduce((s, l) => s + l.remaining, 0));
      const totalMonthlyEmi = round2(loans.filter((l) => l.status === "ACTIVE").reduce((s, l) => s + (l.emiAmount ?? 0), 0));

      return HttpResponse.json({
        range: { from: months[0].toISOString(), to: new Date().toISOString() },
        monthlySummary,
        incomeByMemberAndSource,
        expensesByCategory,
        budgetPerformance,
        debtOverview,
        totalDebtRemaining,
        totalMonthlyEmi,
      });
    }),
  ];
}
