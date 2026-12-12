"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { customInstance } from "@/api/axios-instance";
import type { Bill } from "@/api/generated/models/bill";

export interface FamilyDashboardChild {
  viewerRole: "child";
  allowance: { amount: number; period: string; spendingLimit: number | null } | null;
  ownGoals: GoalSummary[];
  sharedGoals: GoalSummary[];
}

export interface GoalSummary {
  id: string;
  name: string;
  targetAmount: number;
  currentBalance: number;
  percent: number;
}

export interface BudgetHealthRow {
  budgetId: string;
  category: string;
  memberId: string | null;
  limitAmount: number;
  spent: number;
  percent: number;
  status: "green" | "amber" | "red";
  daysLeft: number;
  pace: "on_pace" | "over_pace";
}

export interface RecentTransaction {
  type: "income" | "expense";
  id: string;
  date: string;
  amount: number | null;
  amountHidden: boolean;
  label: string;
  memberId: string | null;
  memberName: string;
}

export interface FamilyDashboardFull {
  viewerRole: "admin" | "adult";
  month: string;
  monthLabelBs: string;
  monthLabelAd: string;
  kpis: {
    incomeThisMonth: number;
    incomeHidden: boolean;
    expensesThisMonth: number;
    expensesChangePercent: number | null;
    savedThisMonth: number;
    savingsRatePercent: number | null;
    budgetRemaining: number;
    budgetLimitTotal: number;
  };
  spendingByCategory: Array<{ category: string; amount: number; lastMonthAmount: number; budgetLimit: number | null }>;
  dueSoon: {
    bills: Array<Bill & { isOverdue: boolean }>;
    loanEmis: Array<{ loanId: string; lender: string; emiAmount: number; dueDate: string }>;
  };
  budgetHealth: BudgetHealthRow[];
  savingsGoalsTop3: GoalSummary[];
  recentTransactions: RecentTransaction[];
  insights: string[];
  setupChecklist: null | { hasMembers: boolean; hasIncome: boolean; hasBudget: boolean; hasBills: boolean; hasGoal: boolean };
}

export type FamilyDashboardResponse = FamilyDashboardFull | FamilyDashboardChild;

export function useFamilyDashboard(familyId: string, month?: string) {
  return useQuery({
    queryKey: ["family-dashboard", familyId, month],
    queryFn: () => customInstance<FamilyDashboardResponse>({ url: `/families/${familyId}/dashboard`, method: "GET", params: month ? { month } : undefined }),
    enabled: !!familyId,
  });
}

export function useInvalidateFamilyDashboard(familyId: string) {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: ["family-dashboard", familyId] });
}
