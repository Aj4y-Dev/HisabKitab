"use client";

import { useQuery } from "@tanstack/react-query";
import { customInstance } from "@/api/axios-instance";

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

export function useFamilyReportsSummary(familyId: string) {
  return useQuery({
    queryKey: ["family-reports", familyId],
    queryFn: () => customInstance<FamilyReportsSummary>({ url: `/families/${familyId}/reports`, method: "GET" }),
    enabled: !!familyId,
  });
}
