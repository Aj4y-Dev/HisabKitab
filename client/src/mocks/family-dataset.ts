/**
 * Stateful, per-family in-memory "database" for the family workspace mock
 * API — mirrors business-dataset.ts's pattern exactly. fam-1 ("Shrestha
 * Pariwar") gets the full 6-month realistic dataset; every other family id
 * (including ones freshly created during this session) starts empty.
 */
import type { FamilyMember } from "@/api/generated/models/familyMember";
import type { FamilyIncome } from "@/api/generated/models/familyIncome";
import type { FamilyExpense } from "@/api/generated/models/familyExpense";
import type { Budget } from "@/api/generated/models/budget";
import type { Bill } from "@/api/generated/models/bill";
import type { Loan } from "@/api/generated/models/loan";
import type { SavingsGoal } from "@/api/generated/models/savingsGoal";
import type { Allowance } from "@/api/generated/models/allowance";
import {
  FAMILY_ID as SEEDED_FAMILY_ID,
  buildFamilyMembers,
  buildFamilyIncomes,
  buildFamilyExpenses,
  buildFamilyBudgets,
  buildFamilyBills,
  buildFamilyLoans,
  buildFamilySavingsGoals,
  buildFamilyAllowances,
} from "./fixtures/family-seed";
import { FAMILY_DATASETS_KEY, loadJSON, debouncedSave } from "./mock-db";

export interface FamilyDataset {
  members: FamilyMember[];
  incomes: FamilyIncome[];
  expenses: FamilyExpense[];
  budgets: Budget[];
  bills: Bill[];
  loans: Loan[];
  savingsGoals: SavingsGoal[];
  allowances: Allowance[];
  privacyMode: "PRIVATE" | "SHARED";
}

const persisted = loadJSON<Record<string, FamilyDataset>>(FAMILY_DATASETS_KEY);
const datasets = new Map<string, FamilyDataset>(persisted ? Object.entries(persisted) : []);
const scheduleSave = debouncedSave(FAMILY_DATASETS_KEY, () => Object.fromEntries(datasets));

function buildSeededDataset(): FamilyDataset {
  return {
    members: buildFamilyMembers(),
    incomes: buildFamilyIncomes(),
    expenses: buildFamilyExpenses(),
    budgets: buildFamilyBudgets(),
    bills: buildFamilyBills(),
    loans: buildFamilyLoans(),
    savingsGoals: buildFamilySavingsGoals(),
    allowances: buildFamilyAllowances(),
    privacyMode: "PRIVATE",
  };
}

function buildEmptyDataset(): FamilyDataset {
  return {
    members: [],
    incomes: [],
    expenses: [],
    budgets: [],
    bills: [],
    loans: [],
    savingsGoals: [],
    allowances: [],
    privacyMode: "SHARED",
  };
}

/**
 * Lazily creates (once) and returns the dataset for a given family id.
 * Every call (read or write) schedules a debounced persist, same as
 * business-dataset.ts's getDataset.
 */
export function getFamilyDataset(familyId: string): FamilyDataset {
  if (!datasets.has(familyId)) {
    datasets.set(
      familyId,
      familyId === SEEDED_FAMILY_ID ? buildSeededDataset() : buildEmptyDataset(),
    );
  }
  scheduleSave();
  return datasets.get(familyId)!;
}

let seq = 1;
export const nextFamilyMockId = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${seq++}`;

/**
 * goal-contributions' real endpoints are keyed only by `goalId` (`/goals/
 * :goalId/contributions`, no `familyId` in the path) — used by
 * handlers-savings-goals.ts to locate which family's dataset owns a given
 * goal without the caller needing to know the family id. Only searches
 * datasets already lazily created via getFamilyDataset() in this session.
 */
export function findDatasetByGoalId(goalId: string): FamilyDataset | undefined {
  for (const dataset of datasets.values()) {
    if (dataset.savingsGoals.some((g) => g.id === goalId)) return dataset;
  }
  return undefined;
}
