// Plain response shapes for GET /families/:familyId/dashboard — no
// class-validator decorators needed (never request bodies), same
// convention as src/dashboard/dto/dashboard-summary.dto.ts. Two
// deliberately separate top-level shapes (not one DTO with optional
// fields) — backend-gaps.md #29: a child viewer gets a structurally
// smaller payload, never the full shape with fields blanked out, so
// there's nothing for a child's browser to even receive.
import { BillFrequency, BillStatus } from 'src/bill/entities/bill.entity';

export class GoalSummaryDto {
  id!: string;
  name!: string;
  targetAmount!: number;
  currentBalance!: number;
  percent!: number;
}

export class FamilyDashboardChildAllowanceDto {
  amount!: number;
  period!: string;
  spendingLimit!: number | null;
}

export class FamilyDashboardChildResponseDto {
  viewerRole!: 'child';
  allowance!: FamilyDashboardChildAllowanceDto | null;
  ownGoals!: GoalSummaryDto[];
  sharedGoals!: GoalSummaryDto[];
}

export class FamilyDashboardKpisDto {
  incomeThisMonth!: number;
  // true if any contributing row was privacy-redacted — the KPI itself
  // always sums whatever the viewer can actually see, never goes null.
  incomeHidden!: boolean;
  expensesThisMonth!: number;
  expensesChangePercent!: number | null;
  savedThisMonth!: number;
  savingsRatePercent!: number | null;
  budgetRemaining!: number;
  budgetLimitTotal!: number;
}

export class FamilyDashboardCategorySpendDto {
  category!: string;
  amount!: number;
  lastMonthAmount!: number;
  budgetLimit!: number | null;
}

export class FamilyDashboardBillDueSoonDto {
  id!: string;
  familyId!: string;
  name!: string;
  amount!: number;
  frequency!: BillFrequency;
  dueDate!: string;
  paidBy!: string | null;
  status!: BillStatus;
  nextDue!: string | null;
  isOverdue!: boolean;
}

export class FamilyDashboardLoanEmiDto {
  loanId!: string;
  lender!: string;
  emiAmount!: number;
  dueDate!: string;
}

export class FamilyDashboardDueSoonDto {
  bills!: FamilyDashboardBillDueSoonDto[];
  loanEmis!: FamilyDashboardLoanEmiDto[];
}

export class FamilyDashboardBudgetHealthDto {
  budgetId!: string;
  category!: string;
  memberId!: string | null;
  limitAmount!: number;
  spent!: number;
  percent!: number;
  status!: 'green' | 'amber' | 'red';
  daysLeft!: number;
  pace!: 'on_pace' | 'over_pace';
}

export class FamilyDashboardRecentTransactionDto {
  type!: 'income' | 'expense';
  id!: string;
  date!: string;
  amount!: number | null;
  amountHidden!: boolean;
  label!: string;
  memberId!: string | null;
  memberName!: string;
}

export class FamilyDashboardSetupChecklistDto {
  hasMembers!: boolean;
  hasIncome!: boolean;
  hasBudget!: boolean;
  hasBills!: boolean;
  hasGoal!: boolean;
}

export class FamilyDashboardResponseDto {
  viewerRole!: 'admin' | 'adult';
  month!: string;
  monthLabelBs!: string;
  monthLabelAd!: string;
  kpis!: FamilyDashboardKpisDto;
  spendingByCategory!: FamilyDashboardCategorySpendDto[];
  dueSoon!: FamilyDashboardDueSoonDto;
  budgetHealth!: FamilyDashboardBudgetHealthDto[];
  savingsGoalsTop3!: GoalSummaryDto[];
  recentTransactions!: FamilyDashboardRecentTransactionDto[];
  insights!: string[];
  setupChecklist!: FamilyDashboardSetupChecklistDto | null;
}
