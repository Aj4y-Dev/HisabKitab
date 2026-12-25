"use client";

import { useQuery } from "@tanstack/react-query";
import { customInstance } from "@/api/axios-instance";

const MOCKING_ENABLED = process.env.NEXT_PUBLIC_API_MOCKING === "enabled";

export interface FamilyReportsSummary {
  range: { from: string; to: string };
  monthlySummary: Array<{ month: string; income: number; expenses: number; savings: number }>;
  incomeByMemberAndSource: Array<{
    memberId: string;
    memberName: string;
    bySource: Array<{ source: string; total: number }>;
    total: number | null;
    hidden: boolean;
  }>;
  expensesByCategory: Array<{ category: string; total: number; lastMonthTotal: number }>;
  budgetPerformance: Array<{
    budgetId: string;
    category: string;
    limitAmount: number;
    months: Array<{ month: string; limit: number; actual: number }>;
    currentSpent: number;
  }>;
  debtOverview: Array<{ loanId: string; lender: string; type: string; remainingOverTime: Array<{ month: string; remaining: number }> }>;
  totalDebtRemaining: number;
  totalMonthlyEmi: number;
}

interface BackendFamilyMonthlySummary {
  months: Array<{ month: string; income: number; expenses: number; net: number }>;
}

interface BackendFamilyIncomeReport {
  bySource: Array<{ source: string; total: number }>;
  byMember: Array<{ memberId: string; memberName: string; total: number | null; totalHidden: boolean }>;
}

interface BackendFamilyExpensesByCategory {
  categories: Array<{ category: string; total: number }>;
}

interface BackendBudgetVsActual {
  budgets: Array<{
    budgetId: string;
    category: string | null;
    memberId: string | null;
    limitAmount: number;
    spent: number;
    remaining: number;
    percentUsed: number;
  }>;
}

interface BackendDebtOverview {
  loans: Array<{ type: string; lender: string | null; principal: number; remaining: number; count: number }>;
  totalPrincipal: number;
  totalRemaining: number;
}

async function fetchRealFamilyReportsSummary(familyId: string): Promise<FamilyReportsSummary> {
  const results = await Promise.allSettled([
    customInstance<BackendFamilyMonthlySummary>({
      url: `/families/${familyId}/reports/monthly-summary`,
      method: "GET",
    }),
    customInstance<BackendFamilyIncomeReport>({
      url: `/families/${familyId}/reports/income`,
      method: "GET",
    }),
    customInstance<BackendFamilyExpensesByCategory>({
      url: `/families/${familyId}/reports/expenses-by-category`,
      method: "GET",
    }),
    customInstance<BackendBudgetVsActual>({
      url: `/families/${familyId}/reports/budget-vs-actual`,
      method: "GET",
    }),
    customInstance<BackendDebtOverview>({
      url: `/families/${familyId}/reports/debt-overview`,
      method: "GET",
    }),
  ]);

  if (results.every((r) => r.status === "rejected")) {
    const firstRejected = results[0];
    if (firstRejected.status === "rejected") throw firstRejected.reason;
  }

  const [monthlyRes, incomeRes, expensesRes, budgetsRes, debtRes] = results;
  const currentMonth = new Date().toISOString().slice(0, 7);

  const months = monthlyRes.status === "fulfilled" ? monthlyRes.value.months : [];
  const income = incomeRes.status === "fulfilled" ? incomeRes.value : { bySource: [], byMember: [] };
  const expenses = expensesRes.status === "fulfilled" ? expensesRes.value.categories : [];
  const budgets = budgetsRes.status === "fulfilled" ? budgetsRes.value.budgets : [];
  const debt = debtRes.status === "fulfilled" ? debtRes.value : { loans: [], totalPrincipal: 0, totalRemaining: 0 };

  return {
    range: {
      from: months[0]?.month ?? "",
      to: months[months.length - 1]?.month ?? currentMonth,
    },
    monthlySummary: months.map((m) => ({
      month: m.month,
      income: m.income,
      expenses: m.expenses,
      savings: m.net,
    })),
    incomeByMemberAndSource: income.byMember.map((m, idx) => ({
      memberId: m.memberId,
      memberName: m.memberName,
      bySource: idx === 0 ? income.bySource : [],
      total: m.total,
      hidden: m.totalHidden,
    })),
    expensesByCategory: expenses.map((c) => ({
      category: c.category,
      total: c.total,
      lastMonthTotal: 0,
    })),
    budgetPerformance: budgets.map((b) => ({
      budgetId: b.budgetId,
      category: b.category ?? "General",
      limitAmount: b.limitAmount,
      months: [{ month: currentMonth, limit: b.limitAmount, actual: b.spent }],
      currentSpent: b.spent,
    })),
    debtOverview: debt.loans.map((l, idx) => ({
      loanId: `${l.type}-${l.lender ?? "unknown"}-${idx}`,
      lender: l.lender ?? "Unknown lender",
      type: l.type,
      remainingOverTime: [{ month: currentMonth, remaining: l.remaining }],
    })),
    totalDebtRemaining: debt.totalRemaining,
    totalMonthlyEmi: 0,
  };
}

/**
 * Fetches family report data. Uses the mock aggregate in mock mode and
 * composes the split backend family-report endpoints against the real API.
 */
export function useFamilyReportsSummary(familyId: string) {
  return useQuery({
    queryKey: ["family-reports", familyId],
    queryFn: () =>
      MOCKING_ENABLED
        ? customInstance<FamilyReportsSummary>({ url: `/families/${familyId}/reports`, method: "GET" })
        : fetchRealFamilyReportsSummary(familyId),
    enabled: !!familyId,
  });
}
