/**
 * backend-gaps.md #28's server-side privacy/redaction rules for the
 * family workspace — mirrors `client/src/mocks/family-privacy.ts`
 * exactly (that file documents the full rationale; this is the real
 * enforcement these mock filters stood in for). Every family resource
 * endpoint (and the dashboard aggregate, gap #29) must run its rows
 * through the matching `visible*` function here before they're ever
 * serialized — hidden data must never reach the response body, not just
 * be hidden client-side.
 *
 * Role meanings:
 * - admin: sees everything, unredacted.
 * - adult: sees shared items + their own income/expenses/loans/budgets;
 *   another member's personal income amount is replaced with `null`
 *   (+ `amountHidden: true`) when the family's `privacyMode` is
 *   "PRIVATE" (still listed, not dropped, so household awareness
 *   survives); another member's personal (non-shared) expenses/
 *   budgets/loans are dropped outright, not redacted.
 * - child: sees only their own allowance, their own savings goals, and
 *   shared family goals — income/expenses/budgets/bills/loans are
 *   entirely empty, not merely redacted.
 */
import { FamilyViewer } from './family-access.service';
import { PrivacyMode } from 'src/families/entities/family.entity';
import { FamilyMember } from 'src/family-members/entities/family-member.entity';
import { FamilyIncome } from 'src/family-income/entities/family-income.entity';
import { FamilyExpense } from 'src/family-expense/entities/family-expense.entity';
import { Budget } from 'src/budget/entities/budget.entity';
import { Loan } from 'src/loan/entities/loan.entity';
import { SavingsGoal } from 'src/savings-goal/entities/savings-goal.entity';
import { Allowance } from 'src/allowance/entities/allowance.entity';
import { GoalContribution } from 'src/goal-contribution/entities/goal-contribution.entity';

export function isChildViewer(viewer: FamilyViewer): boolean {
  return viewer.role === 'child';
}

export type RedactedIncome = Omit<FamilyIncome, 'amount'> & {
  amount: number | null;
  amountHidden: boolean;
};

/** Income: a child sees none; an adult sees all rows but another member's amount is redacted under PRIVATE. */
export function visibleIncomes(
  incomes: FamilyIncome[],
  viewer: FamilyViewer,
  privacyMode: PrivacyMode,
): RedactedIncome[] {
  if (isChildViewer(viewer)) return [];
  return incomes.map((income) => {
    const isOwn =
      viewer.role === 'admin' || income.memberId === viewer.memberId;
    const hidden = !isOwn && privacyMode === PrivacyMode.PRIVATE;
    return {
      ...income,
      amount: hidden ? null : income.amount,
      amountHidden: hidden,
    };
  });
}

/** Expenses: a child sees none; an adult sees shared expenses + their own, other members' personal expenses are dropped. */
export function visibleExpenses(
  expenses: FamilyExpense[],
  viewer: FamilyViewer,
): FamilyExpense[] {
  if (isChildViewer(viewer)) return [];
  if (viewer.role === 'admin') return expenses;
  return expenses.filter((e) => e.isShared || e.memberId === viewer.memberId);
}

/** Budgets: a child sees none; an adult sees family-wide budgets (no memberId) + budgets scoped to themselves. */
export function visibleBudgets(
  budgets: Budget[],
  viewer: FamilyViewer,
): Budget[] {
  if (isChildViewer(viewer)) return [];
  if (viewer.role === 'admin') return budgets;
  return budgets.filter(
    (b) => b.memberId === null || b.memberId === viewer.memberId,
  );
}

/** Bills: family-wide by nature (no per-member ownership) — visible to admin/adult, hidden entirely from a child. */
export function visibleBills<T>(bills: T[], viewer: FamilyViewer): T[] {
  return isChildViewer(viewer) ? [] : bills;
}

/** Loans: a child sees none; an adult sees only their own loans. */
export function visibleLoans(loans: Loan[], viewer: FamilyViewer): Loan[] {
  if (isChildViewer(viewer)) return [];
  if (viewer.role === 'admin') return loans;
  return loans.filter((l) => l.memberId === viewer.memberId);
}

/** Savings goals: a child sees shared goals (ownerId null) + their own; admin/adult see everything. */
export function visibleSavingsGoals(
  goals: SavingsGoal[],
  viewer: FamilyViewer,
): SavingsGoal[] {
  if (!isChildViewer(viewer)) return goals;
  return goals.filter(
    (g) => g.ownerId === null || g.ownerId === viewer.memberId,
  );
}

/** Allowances: a child sees only their own allowance; admin/adult see all. */
export function visibleAllowances(
  allowances: Allowance[],
  viewer: FamilyViewer,
): Allowance[] {
  if (!isChildViewer(viewer)) return allowances;
  return allowances.filter((a) => a.childId === viewer.memberId);
}

/**
 * Goal contributions: a child sees none, even on a shared goal they
 * can otherwise see — a contribution row reveals a specific member's
 * amount and date, the same category of detail income/expenses
 * redact-or-drop for a child. Admin/adult see all contributions on a
 * goal they already have access to (GoalAccessGuard 404s outright on a
 * goal the viewer can't see at all, before this ever runs).
 */
export function visibleGoalContributions(
  contributions: GoalContribution[],
  viewer: FamilyViewer,
): GoalContribution[] {
  return isChildViewer(viewer) ? [] : contributions;
}

/** Members list: never filtered by row — everyone can see who's in the family — but monthly_income follows the same redaction rule as visibleIncomes. */
export function visibleMembers(
  members: FamilyMember[],
  viewer: FamilyViewer,
  privacyMode: PrivacyMode,
): Array<FamilyMember & { incomeHidden: boolean }> {
  return members.map((m) => {
    const isOwn = viewer.role === 'admin' || m.id === viewer.memberId;
    const hidden = !isOwn && privacyMode === PrivacyMode.PRIVATE;
    return {
      ...m,
      monthly_income: hidden ? null : m.monthly_income,
      incomeHidden: hidden,
    } as FamilyMember & {
      incomeHidden: boolean;
    };
  });
}
