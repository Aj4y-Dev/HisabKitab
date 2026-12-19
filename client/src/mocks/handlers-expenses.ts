/**
 * Expenses — matches the real generated `expenses.ts` client exactly:
 * `GET /businesses/:businessId/expenses` is a plain `Expense[]` (not
 * paginated, like the customer list — the UI filters/searches
 * client-side), plus a real `GET .../expenses/summary` category breakdown.
 */
import { http, HttpResponse } from "msw";
import { TENANT_API_BASE } from "./api-base";
import type { RequestHandler } from "msw";
import type { Expense } from "@/api/generated/models/expense";
import { getDataset, nextMockId } from "./business-dataset";
import { getScenario } from "./scenario";
import { applySlowScenario, rotatingError, validationError } from "./scenario-responses";
import { MOCK_AUTH_USER } from "./mock-session";

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function expensesHandlers(): RequestHandler[] {
  return [
    http.get(`${TENANT_API_BASE}/businesses/:businessId/expenses/summary`, async ({ params, request }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return rotatingError("expenses-summary");
      const dataset = getDataset(String(params.businessId));
      const url = new URL(request.url);
      const from = url.searchParams.get("from");
      const to = url.searchParams.get("to");

      let items = dataset.expenses;
      if (from) items = items.filter((e) => e.date >= from);
      if (to) items = items.filter((e) => e.date <= to);

      const totals = new Map<string, number>();
      for (const e of items) totals.set(e.category, round2((totals.get(e.category) ?? 0) + e.amount));

      const byCategory = [...totals.entries()]
        .map(([category, total]) => ({ category, total }))
        .sort((a, b) => b.total - a.total);
      const grandTotal = round2(byCategory.reduce((s, c) => s + c.total, 0));
      return HttpResponse.json({ byCategory, grandTotal });
    }),

    http.get(`${TENANT_API_BASE}/businesses/:businessId/expenses`, async ({ params, request }) => {
      await applySlowScenario();
      const scenario = getScenario();
      if (scenario === "errors") return rotatingError("expenses-list");
      const dataset = getDataset(String(params.businessId));
      const url = new URL(request.url);
      const from = url.searchParams.get("from");
      const to = url.searchParams.get("to");

      let items = scenario === "empty" ? [] : [...dataset.expenses];
      if (from) items = items.filter((e) => e.date >= from);
      if (to) items = items.filter((e) => e.date <= to);
      return HttpResponse.json(items);
    }),

    http.get(`${TENANT_API_BASE}/businesses/:businessId/expenses/:id`, async ({ params }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return rotatingError("expense-one");
      const dataset = getDataset(String(params.businessId));
      const expense = dataset.expenses.find((e) => e.id === params.id);
      if (!expense) return HttpResponse.json({ statusCode: 404, message: "Expense not found" }, { status: 404 });
      return HttpResponse.json(expense);
    }),

    http.post(`${TENANT_API_BASE}/businesses/:businessId/expenses`, async ({ params, request }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return validationError({ amount: "Enter an amount greater than 0." });
      const businessId = String(params.businessId);
      const dataset = getDataset(businessId);
      const body = (await request.json().catch(() => ({}))) as Partial<Expense>;
      if (!body.amount || body.amount <= 0) return validationError({ amount: "Enter an amount greater than 0." });
      if (!body.date) return validationError({ date: "Pick a date." });

      const expense: Expense = {
        id: nextMockId("exp"),
        businessId,
        category: body.category || "Other",
        amount: round2(body.amount),
        date: new Date(body.date).toISOString(),
        description: body.description ?? "",
        attachmentUrl: body.attachmentUrl ?? "",
        createdBy: MOCK_AUTH_USER.fullName ?? "You",
      };
      dataset.expenses.unshift(expense);
      return HttpResponse.json(expense, { status: 201 });
    }),

    http.patch(`${TENANT_API_BASE}/businesses/:businessId/expenses/:id`, async ({ params, request }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return validationError({ amount: "Enter a valid amount." });
      const dataset = getDataset(String(params.businessId));
      const expense = dataset.expenses.find((e) => e.id === params.id);
      if (!expense) return HttpResponse.json({ statusCode: 404, message: "Expense not found" }, { status: 404 });
      const body = (await request.json().catch(() => ({}))) as Partial<Expense>;
      Object.assign(expense, body);
      if (body.amount !== undefined) expense.amount = round2(body.amount);
      if (body.date) expense.date = new Date(body.date).toISOString();
      return HttpResponse.json(expense);
    }),

    http.delete(`${TENANT_API_BASE}/businesses/:businessId/expenses/:id`, async ({ params }) => {
      await applySlowScenario();
      const dataset = getDataset(String(params.businessId));
      const idx = dataset.expenses.findIndex((e) => e.id === params.id);
      if (idx === -1) return HttpResponse.json({ statusCode: 404, message: "Expense not found" }, { status: 404 });
      dataset.expenses.splice(idx, 1);
      return HttpResponse.json({ message: "Expense deleted." });
    }),
  ];
}
