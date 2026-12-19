/**
 * Family budgets — matches the real generated `budgets.ts` client exactly
 * (create/list/one/update/remove + a real `.../budgets/:id/progress`
 * route whose response shape isn't documented, see docs/backend-gaps.md,
 * so the shape here is this mock's own contract). "Copy last month's
 * budgets" has no documented real endpoint either — mocked as a
 * superset action that duplicates any MONTHLY budget whose startDate is
 * before the current month into a fresh one dated this month.
 *
 * `computeBudgetSpent` is exported for handlers-family-expenses.ts (an
 * ordinary top-level import, not a circular one — this module never
 * needs anything from that one) so an expense save's "over-budget"
 * preview and this file's own progress bars always agree, satisfying the
 * "budgets progress matches expenses" consistency requirement from a
 * single source of truth rather than two parallel calculations.
 */
import { http, HttpResponse } from "msw";
import { TENANT_API_BASE } from "./api-base";
import type { RequestHandler } from "msw";
import type { Budget } from "@/api/generated/models/budget";
import { getFamilyDataset, nextFamilyMockId, type FamilyDataset } from "./family-dataset";
import { getFamilyViewer, visibleBudgets } from "./family-privacy";
import { getScenario } from "./scenario";
import { applySlowScenario, rotatingError, validationError } from "./scenario-responses";

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function getCurrentBudgetPeriodRange(budget: Budget): { start: Date; end: Date } {
  if (budget.endDate) {
    return { start: new Date(budget.startDate), end: new Date(budget.endDate) };
  }
  const now = new Date();
  if (budget.period === "YEARLY") {
    return { start: new Date(now.getFullYear(), 0, 1), end: new Date(now.getFullYear() + 1, 0, 1) };
  }
  if (budget.period === "WEEKLY") {
    const start = new Date(budget.startDate);
    const periodMs = 7 * 24 * 60 * 60 * 1000;
    const periodsElapsed = Math.max(0, Math.floor((now.getTime() - start.getTime()) / periodMs));
    const periodStart = new Date(start.getTime() + periodsElapsed * periodMs);
    return { start: periodStart, end: new Date(periodStart.getTime() + periodMs) };
  }
  return { start: new Date(now.getFullYear(), now.getMonth(), 1), end: new Date(now.getFullYear(), now.getMonth() + 1, 1) };
}

export function computeBudgetSpent(budget: Budget, dataset: FamilyDataset, extraExpense?: { category: string; memberId: string | null; amount: number; date: string }): number {
  const { start, end } = getCurrentBudgetPeriodRange(budget);
  const matches = (category: string, memberId: string | null, date: string) => {
    const d = new Date(date);
    if (d < start || d >= end) return false;
    if (budget.category && category !== budget.category) return false;
    if (budget.memberId && memberId !== budget.memberId) return false;
    return true;
  };
  let total = dataset.expenses
    .filter((e) => matches(e.category, e.memberId, e.date))
    .reduce((s, e) => s + e.amount, 0);
  if (extraExpense && matches(extraExpense.category, extraExpense.memberId, extraExpense.date)) {
    total += extraExpense.amount;
  }
  return round2(total);
}

export function budgetProgress(budget: Budget, dataset: FamilyDataset) {
  const { start, end } = getCurrentBudgetPeriodRange(budget);
  const spent = computeBudgetSpent(budget, dataset);
  const remaining = round2(budget.limitAmount - spent);
  const percent = budget.limitAmount > 0 ? round2((spent / budget.limitAmount) * 100) : 0;
  const now = new Date();
  const daysLeft = Math.max(0, Math.ceil((end.getTime() - now.getTime()) / (24 * 60 * 60 * 1000)));
  const totalDays = Math.max(1, Math.ceil((end.getTime() - start.getTime()) / (24 * 60 * 60 * 1000)));
  const elapsedDays = Math.min(totalDays, totalDays - daysLeft);
  const timeElapsedPercent = round2((elapsedDays / totalDays) * 100);
  return {
    limitAmount: budget.limitAmount,
    spent,
    remaining,
    percent,
    periodStart: start.toISOString(),
    periodEnd: end.toISOString(),
    daysLeft,
    timeElapsedPercent,
    pace: percent > timeElapsedPercent ? "over_pace" : "on_pace",
  };
}

export function budgetsHandlers(): RequestHandler[] {
  return [
    http.get(`${TENANT_API_BASE}/families/:familyId/budgets`, async ({ params }) => {
      await applySlowScenario();
      const scenario = getScenario();
      if (scenario === "errors") return rotatingError("budgets-list");
      const dataset = getFamilyDataset(String(params.familyId));
      const viewer = getFamilyViewer(dataset);
      const items = scenario === "empty" ? [] : visibleBudgets(dataset.budgets, viewer);
      return HttpResponse.json(items);
    }),

    http.get(`${TENANT_API_BASE}/families/:familyId/budgets/:id`, async ({ params }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return rotatingError("budget-one");
      const dataset = getFamilyDataset(String(params.familyId));
      const budget = dataset.budgets.find((b) => b.id === params.id);
      if (!budget) return HttpResponse.json({ statusCode: 404, message: "Budget not found" }, { status: 404 });
      return HttpResponse.json(budget);
    }),

    http.get(`${TENANT_API_BASE}/families/:familyId/budgets/:id/progress`, async ({ params }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return rotatingError("budget-progress");
      const dataset = getFamilyDataset(String(params.familyId));
      const budget = dataset.budgets.find((b) => b.id === params.id);
      if (!budget) return HttpResponse.json({ statusCode: 404, message: "Budget not found" }, { status: 404 });
      return HttpResponse.json(budgetProgress(budget, dataset));
    }),

    http.post(`${TENANT_API_BASE}/families/:familyId/budgets`, async ({ params, request }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return validationError({ limitAmount: "Enter a limit greater than 0." });
      const dataset = getFamilyDataset(String(params.familyId));
      const body = (await request.json().catch(() => ({}))) as Partial<Budget>;
      if (!body.limitAmount || body.limitAmount <= 0) return validationError({ limitAmount: "Enter a limit greater than 0." });
      if (!body.period) return validationError({ period: "Choose a period." });
      if (!body.startDate) return validationError({ startDate: "Pick a start date." });

      const budget: Budget = {
        id: nextFamilyMockId("fbud"),
        familyId: String(params.familyId),
        memberId: body.memberId ?? null,
        category: body.category ?? "",
        limitAmount: round2(body.limitAmount),
        period: body.period,
        startDate: new Date(body.startDate).toISOString(),
        endDate: body.endDate ? new Date(body.endDate).toISOString() : null,
      };
      dataset.budgets.push(budget);
      return HttpResponse.json(budget, { status: 201 });
    }),

    http.post(`${TENANT_API_BASE}/families/:familyId/budgets/copy-last-month`, async ({ params }) => {
      await applySlowScenario();
      const dataset = getFamilyDataset(String(params.familyId));
      const now = new Date();
      const thisMonthStart = new Date(now.getFullYear(), now.getMonth(), 1);
      const existingKeys = new Set(
        dataset.budgets
          .filter((b) => b.period === "MONTHLY" && new Date(b.startDate) >= thisMonthStart)
          .map((b) => `${b.category}|${b.memberId}`),
      );
      const toCopy = dataset.budgets.filter(
        (b) => b.period === "MONTHLY" && new Date(b.startDate) < thisMonthStart && !existingKeys.has(`${b.category}|${b.memberId}`),
      );
      const created = toCopy.map((b) => {
        const copy: Budget = { ...b, id: nextFamilyMockId("fbud"), startDate: thisMonthStart.toISOString(), endDate: null };
        dataset.budgets.push(copy);
        return copy;
      });
      return HttpResponse.json(created, { status: 201 });
    }),

    http.patch(`${TENANT_API_BASE}/families/:familyId/budgets/:id`, async ({ params, request }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return validationError({ limitAmount: "Enter a valid limit." });
      const dataset = getFamilyDataset(String(params.familyId));
      const budget = dataset.budgets.find((b) => b.id === params.id);
      if (!budget) return HttpResponse.json({ statusCode: 404, message: "Budget not found" }, { status: 404 });
      const body = (await request.json().catch(() => ({}))) as Partial<Budget>;
      Object.assign(budget, body);
      if (body.limitAmount !== undefined) budget.limitAmount = round2(body.limitAmount);
      return HttpResponse.json(budget);
    }),

    http.delete(`${TENANT_API_BASE}/families/:familyId/budgets/:id`, async ({ params }) => {
      await applySlowScenario();
      const dataset = getFamilyDataset(String(params.familyId));
      const idx = dataset.budgets.findIndex((b) => b.id === params.id);
      if (idx === -1) return HttpResponse.json({ statusCode: 404, message: "Budget not found" }, { status: 404 });
      dataset.budgets.splice(idx, 1);
      return HttpResponse.json({ message: "Budget deleted." });
    }),
  ];
}
