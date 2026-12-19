/**
 * Family expenses — matches the real generated `family-expenses.ts`
 * client (create/list/one/update/remove, plain array, date-range filter
 * on list, plus a real `.../expenses/summary` whose response shape isn't
 * documented — see docs/backend-gaps.md — so the shape here is this
 * mock's own contract).
 *
 * "Over-budget warning on save" (Phase 7 spec, section D) is computed
 * server-side on create/update: any budget whose category/member scope
 * matches this expense gets re-summed (via handlers-budgets.ts's
 * computeBudgetSpent, the same function the Budgets page's progress bars
 * use) INCLUDING the new amount, and attached as `budgetWarnings` on the
 * response — a true preview ("server decides"), not a client guess.
 */
import { http, HttpResponse } from "msw";
import { TENANT_API_BASE } from "./api-base";
import type { RequestHandler } from "msw";
import type { FamilyExpense } from "@/api/generated/models/familyExpense";
import { getFamilyDataset, nextFamilyMockId, type FamilyDataset } from "./family-dataset";
import { getFamilyViewer, visibleExpenses } from "./family-privacy";
import { computeBudgetSpent } from "./handlers-budgets";
import { getScenario } from "./scenario";
import { applySlowScenario, rotatingError, validationError } from "./scenario-responses";

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

interface BudgetWarning {
  budgetId: string;
  category: string;
  limitAmount: number;
  spent: number;
  overBy: number;
}

function budgetWarningsFor(dataset: FamilyDataset, expense: { category: string; memberId: string | null; amount: number; date: string }): BudgetWarning[] {
  const warnings: BudgetWarning[] = [];
  for (const budget of dataset.budgets) {
    if (budget.category && budget.category !== expense.category) continue;
    if (budget.memberId && budget.memberId !== expense.memberId) continue;
    const spent = computeBudgetSpent(budget, dataset, expense);
    if (spent > budget.limitAmount) {
      warnings.push({ budgetId: budget.id, category: budget.category || expense.category, limitAmount: budget.limitAmount, spent, overBy: round2(spent - budget.limitAmount) });
    }
  }
  return warnings;
}

export function familyExpensesHandlers(): RequestHandler[] {
  return [
    http.get(`${TENANT_API_BASE}/families/:familyId/expenses/summary`, async ({ params, request }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return rotatingError("family-expenses-summary");
      const dataset = getFamilyDataset(String(params.familyId));
      const viewer = getFamilyViewer(dataset);
      const url = new URL(request.url);
      const from = url.searchParams.get("from");
      const to = url.searchParams.get("to");

      let items = dataset.expenses;
      if (from) items = items.filter((e) => e.date >= from);
      if (to) items = items.filter((e) => e.date <= to);
      items = visibleExpenses(items, viewer);

      const totals = new Map<string, number>();
      for (const e of items) totals.set(e.category, round2((totals.get(e.category) ?? 0) + e.amount));
      const byCategory = [...totals.entries()].map(([category, total]) => ({ category, total })).sort((a, b) => b.total - a.total);
      const grandTotal = round2(byCategory.reduce((s, c) => s + c.total, 0));
      return HttpResponse.json({ byCategory, grandTotal });
    }),

    http.get(`${TENANT_API_BASE}/families/:familyId/expenses`, async ({ params, request }) => {
      await applySlowScenario();
      const scenario = getScenario();
      if (scenario === "errors") return rotatingError("family-expenses-list");
      const dataset = getFamilyDataset(String(params.familyId));
      const viewer = getFamilyViewer(dataset);
      const url = new URL(request.url);
      const from = url.searchParams.get("from");
      const to = url.searchParams.get("to");

      let items = scenario === "empty" ? [] : [...dataset.expenses];
      if (from) items = items.filter((e) => e.date >= from);
      if (to) items = items.filter((e) => e.date <= to);
      return HttpResponse.json(visibleExpenses(items, viewer));
    }),

    http.get(`${TENANT_API_BASE}/families/:familyId/expenses/:id`, async ({ params }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return rotatingError("family-expense-one");
      const dataset = getFamilyDataset(String(params.familyId));
      const expense = dataset.expenses.find((e) => e.id === params.id);
      if (!expense) return HttpResponse.json({ statusCode: 404, message: "Expense not found" }, { status: 404 });
      const viewer = getFamilyViewer(dataset);
      const [visible] = visibleExpenses([expense], viewer);
      if (!visible) return HttpResponse.json({ statusCode: 404, message: "Expense not found" }, { status: 404 });
      return HttpResponse.json(visible);
    }),

    http.post(`${TENANT_API_BASE}/families/:familyId/expenses`, async ({ params, request }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return validationError({ amount: "Enter an amount greater than 0." });
      const dataset = getFamilyDataset(String(params.familyId));
      const body = (await request.json().catch(() => ({}))) as Partial<FamilyExpense>;
      if (!body.amount || body.amount <= 0) return validationError({ amount: "Enter an amount greater than 0." });
      if (!body.date) return validationError({ date: "Pick a date." });

      const expense: FamilyExpense = {
        id: nextFamilyMockId("fexp"),
        familyId: String(params.familyId),
        memberId: body.memberId ?? null,
        amount: round2(body.amount),
        category: body.category || "Other",
        date: new Date(body.date).toISOString(),
        paymentMethod: body.paymentMethod ?? "CASH",
        isShared: body.isShared ?? false,
        sharedWith: body.isShared ? (body.sharedWith ?? null) : null,
        attachmentUrl: body.attachmentUrl ?? "",
        notes: body.notes ?? "",
      };
      const budgetWarnings = budgetWarningsFor(dataset, expense);
      dataset.expenses.unshift(expense);
      return HttpResponse.json({ ...expense, budgetWarnings }, { status: 201 });
    }),

    http.patch(`${TENANT_API_BASE}/families/:familyId/expenses/:id`, async ({ params, request }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return validationError({ amount: "Enter a valid amount." });
      const dataset = getFamilyDataset(String(params.familyId));
      const expense = dataset.expenses.find((e) => e.id === params.id);
      if (!expense) return HttpResponse.json({ statusCode: 404, message: "Expense not found" }, { status: 404 });
      const body = (await request.json().catch(() => ({}))) as Partial<FamilyExpense>;
      Object.assign(expense, body);
      if (body.amount !== undefined) expense.amount = round2(body.amount);
      if (body.date) expense.date = new Date(body.date).toISOString();
      const budgetWarnings = budgetWarningsFor(dataset, expense);
      return HttpResponse.json({ ...expense, budgetWarnings });
    }),

    http.delete(`${TENANT_API_BASE}/families/:familyId/expenses/:id`, async ({ params }) => {
      await applySlowScenario();
      const dataset = getFamilyDataset(String(params.familyId));
      const idx = dataset.expenses.findIndex((e) => e.id === params.id);
      if (idx === -1) return HttpResponse.json({ statusCode: 404, message: "Expense not found" }, { status: 404 });
      dataset.expenses.splice(idx, 1);
      return HttpResponse.json({ message: "Expense deleted." });
    }),
  ];
}
