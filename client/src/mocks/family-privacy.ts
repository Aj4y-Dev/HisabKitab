/**
 * Shared, server-side visibility/redaction rules for the family workspace —
 * consumed by every handlers-family-*.ts file so privacy enforcement lives
 * in exactly one place instead of being re-derived per handler. This is a
 * deliberate departure from the business side (where permission gating is
 * mostly client-side, see docs/backend-gaps.md gap #25): hidden family data
 * must never leave the mock's JSON response, only client-side CSS, so these
 * filters run before any HttpResponse.json(...) call. The real backend
 * doesn't enforce any of this yet — see docs/backend-gaps.md gap #28 for
 * the target server-side contract.
 *
 * Role meanings (see Phase 7 spec):
 * - admin: sees everything.
 * - adult: sees shared items + their own income/expenses/loans; another
 *   member's personal income amount is replaced with PRIVACY_HIDDEN_LABEL
 *   when the family's privacyMode is "PRIVATE" (still listed, not dropped,
 *   so household awareness survives); another member's personal (non-
 *   shared) expenses/loans/budgets are dropped outright, not redacted.
 * - child: sees only their own allowance, their own savings goals, and
 *   shared family goals — income/expenses/budgets/bills/loans are entirely
 *   empty for a child, not merely redacted.
 */
import type { FamilyDataset } from "./family-dataset";
import type { FamilyMember } from "@/api/generated/models/familyMember";
import type { FamilyIncome } from "@/api/generated/models/familyIncome";
import type { FamilyExpense } from "@/api/generated/models/familyExpense";
import type { Budget } from "@/api/generated/models/budget";
import type { Loan } from "@/api/generated/models/loan";
import type { SavingsGoal } from "@/api/generated/models/savingsGoal";
import type { Allowance } from "@/api/generated/models/allowance";
import { getFamilyViewRole, type FamilyViewRole } from "./family-role";

export const PRIVACY_HIDDEN_LABEL = "Hidden by privacy settings";

export interface FamilyViewer {
  role: FamilyViewRole;
  /** The seeded member this viewer maps to — null for "admin" (viewer is the account owner, not a row in `members`). */
  memberId: string | null;
}

/**
 * Resolves the dev "view as" toggle (family-role.ts) to a concrete viewer
 * for THIS family — "adult"/"child" map to the first member of that role
 * in the dataset, so the mapping works for any family, not just fam-1.
 */
export function getFamilyViewer(dataset: FamilyDataset): FamilyViewer {
  const role = getFamilyViewRole();
  if (role === "admin") return { role, memberId: null };
  const member = dataset.members.find((m) => m.role === role);
  return { role, memberId: member?.id ?? null };
}

export function isChildViewer(viewer: FamilyViewer): boolean {
  return viewer.role === "child";
}

/** Income: a child sees none; an adult sees all rows but another member's amount is redacted under PRIVATE. */
export type RedactedIncome = Omit<FamilyIncome, "amount"> & { amount: number | null; amountHidden: boolean };

export function visibleIncomes(incomes: FamilyIncome[], viewer: FamilyViewer, dataset: FamilyDataset): RedactedIncome[] {
  if (isChildViewer(viewer)) return [];
  return incomes.map((income) => {
    const isOwn = viewer.role === "admin" || income.memberId === viewer.memberId;
    const hidden = !isOwn && dataset.privacyMode === "PRIVATE";
    return { ...income, amount: hidden ? null : income.amount, amountHidden: hidden };
  });
}

/** Expenses: a child sees none; an adult sees shared expenses + their own, other members' personal expenses are dropped. */
export function visibleExpenses(expenses: FamilyExpense[], viewer: FamilyViewer): FamilyExpense[] {
  if (isChildViewer(viewer)) return [];
  if (viewer.role === "admin") return expenses;
  return expenses.filter((e) => e.isShared || e.memberId === viewer.memberId);
}

/** Budgets: a child sees none; an adult sees family-wide budgets (no memberId) + budgets scoped to themselves. */
export function visibleBudgets(budgets: Budget[], viewer: FamilyViewer): Budget[] {
  if (isChildViewer(viewer)) return [];
  if (viewer.role === "admin") return budgets;
  return budgets.filter((b) => b.memberId === null || b.memberId === viewer.memberId);
}

/** Bills: family-wide by nature (no per-member ownership) — visible to admin/adult, hidden entirely from a child. */
export function visibleBills<T>(bills: T[], viewer: FamilyViewer): T[] {
  return isChildViewer(viewer) ? [] : bills;
}

/** Loans: a child sees none; an adult sees only their own loans. */
export function visibleLoans(loans: Loan[], viewer: FamilyViewer): Loan[] {
  if (isChildViewer(viewer)) return [];
  if (viewer.role === "admin") return loans;
  return loans.filter((l) => l.memberId === viewer.memberId);
}

/** Savings goals: a child sees shared goals (ownerId null) + their own; admin/adult see everything. */
export function visibleSavingsGoals(goals: SavingsGoal[], viewer: FamilyViewer): SavingsGoal[] {
  if (!isChildViewer(viewer)) return goals;
  return goals.filter((g) => g.ownerId === null || g.ownerId === viewer.memberId);
}

/** Allowances: a child sees only their own allowance card; admin/adult see all. */
export function visibleAllowances(allowances: Allowance[], viewer: FamilyViewer): Allowance[] {
  if (!isChildViewer(viewer)) return allowances;
  return allowances.filter((a) => a.childId === viewer.memberId);
}

/** Members list: never redacted — everyone can see who's in the family — but monthly_income respects the same income-privacy rule as visibleIncomes. */
export function visibleMembers(members: FamilyMember[], viewer: FamilyViewer, dataset: FamilyDataset): Array<FamilyMember & { incomeHidden: boolean }> {
  return members.map((m) => {
    const isOwn = viewer.role === "admin" || m.id === viewer.memberId;
    const hidden = !isOwn && dataset.privacyMode === "PRIVATE";
    return { ...m, monthly_income: hidden ? 0 : m.monthly_income, incomeHidden: hidden };
  });
}
