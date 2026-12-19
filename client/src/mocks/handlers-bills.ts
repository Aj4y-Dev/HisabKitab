/**
 * Family bills — matches the real generated `bills.ts` client exactly
 * (create/list/one/update/remove + the real `.../bills/:id/mark-paid`
 * action). `MarkBillPaidDto` only declares `paidBy` — the mark-paid
 * dialog's amount/date/method fields have no documented real counterpart
 * (docs/backend-gaps.md gap #32) so the mock accepts them as an
 * optional superset on the same route.
 *
 * Paying a bill here also creates a matching FamilyExpense (same
 * category as the bill, same amount/date/payer/method) so "bill payments
 * create expenses" holds and a budget scoped to that category reacts
 * immediately — and, for a recurring bill, rolls `dueDate`/`nextDue`
 * forward and resets `status` to PENDING for the new cycle.
 */
import { http, HttpResponse } from "msw";
import { TENANT_API_BASE } from "./api-base";
import type { RequestHandler } from "msw";
import type { Bill } from "@/api/generated/models/bill";
import type { FamilyExpense } from "@/api/generated/models/familyExpense";
import { getFamilyDataset, nextFamilyMockId } from "./family-dataset";
import { getFamilyViewer, visibleBills } from "./family-privacy";
import { BILL_PRESETS } from "@/features/family/constants";
import { getScenario } from "./scenario";
import { applySlowScenario, rotatingError, validationError } from "./scenario-responses";

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function categoryForBillName(name: string): string {
  const preset = BILL_PRESETS.find((p) => p.name === name);
  return preset?.category ?? "Household";
}

function nextDueAfter(dueDateIso: string, frequency: Bill["frequency"]): string {
  const d = new Date(dueDateIso);
  if (frequency === "WEEKLY") d.setDate(d.getDate() + 7);
  else if (frequency === "MONTHLY") d.setMonth(d.getMonth() + 1);
  else if (frequency === "QUARTERLY") d.setMonth(d.getMonth() + 3);
  else if (frequency === "YEARLY") d.setFullYear(d.getFullYear() + 1);
  return d.toISOString();
}

export function billsHandlers(): RequestHandler[] {
  return [
    http.get(`${TENANT_API_BASE}/families/:familyId/bills`, async ({ params }) => {
      await applySlowScenario();
      const scenario = getScenario();
      if (scenario === "errors") return rotatingError("bills-list");
      const dataset = getFamilyDataset(String(params.familyId));
      const viewer = getFamilyViewer(dataset);
      return HttpResponse.json(scenario === "empty" ? [] : visibleBills(dataset.bills, viewer));
    }),

    http.get(`${TENANT_API_BASE}/families/:familyId/bills/:id`, async ({ params }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return rotatingError("bill-one");
      const dataset = getFamilyDataset(String(params.familyId));
      const bill = dataset.bills.find((b) => b.id === params.id);
      if (!bill) return HttpResponse.json({ statusCode: 404, message: "Bill not found" }, { status: 404 });
      return HttpResponse.json(bill);
    }),

    http.post(`${TENANT_API_BASE}/families/:familyId/bills`, async ({ params, request }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return validationError({ amount: "Enter an amount greater than 0." });
      const dataset = getFamilyDataset(String(params.familyId));
      const body = (await request.json().catch(() => ({}))) as Partial<Bill>;
      if (!body.name?.trim()) return validationError({ name: "Enter a bill name." });
      if (!body.amount || body.amount <= 0) return validationError({ amount: "Enter an amount greater than 0." });
      if (!body.dueDate) return validationError({ dueDate: "Pick a due date." });

      const bill: Bill = {
        id: nextFamilyMockId("fbill"),
        familyId: String(params.familyId),
        name: body.name.trim(),
        amount: round2(body.amount),
        frequency: body.frequency ?? "MONTHLY",
        dueDate: new Date(body.dueDate).toISOString(),
        paidBy: null,
        status: "PENDING",
        nextDue: null,
      };
      dataset.bills.push(bill);
      return HttpResponse.json(bill, { status: 201 });
    }),

    http.post(`${TENANT_API_BASE}/families/:familyId/bills/:id/mark-paid`, async ({ params, request }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return validationError({ paidBy: "Select who paid this bill." });
      const dataset = getFamilyDataset(String(params.familyId));
      const bill = dataset.bills.find((b) => b.id === params.id);
      if (!bill) return HttpResponse.json({ statusCode: 404, message: "Bill not found" }, { status: 404 });
      const body = (await request.json().catch(() => ({}))) as { paidBy?: string; amount?: number; date?: string; method?: FamilyExpense["paymentMethod"] };
      if (!body.paidBy) return validationError({ paidBy: "Select who paid this bill." });

      const amount = round2(body.amount ?? bill.amount);
      const date = body.date ? new Date(body.date).toISOString() : new Date().toISOString();

      const expense: FamilyExpense = {
        id: nextFamilyMockId("fexp"),
        familyId: String(params.familyId),
        memberId: body.paidBy,
        amount,
        category: categoryForBillName(bill.name),
        date,
        paymentMethod: body.method ?? "CASH",
        isShared: true,
        sharedWith: null,
        attachmentUrl: "",
        notes: `${bill.name} bill payment`,
      };
      dataset.expenses.unshift(expense);

      bill.paidBy = body.paidBy;
      bill.status = "PAID";
      if (bill.frequency !== "ONE_TIME") {
        bill.nextDue = nextDueAfter(bill.dueDate, bill.frequency);
      }
      return HttpResponse.json(bill);
    }),

    http.patch(`${TENANT_API_BASE}/families/:familyId/bills/:id`, async ({ params, request }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return validationError({ amount: "Enter a valid amount." });
      const dataset = getFamilyDataset(String(params.familyId));
      const bill = dataset.bills.find((b) => b.id === params.id);
      if (!bill) return HttpResponse.json({ statusCode: 404, message: "Bill not found" }, { status: 404 });
      const body = (await request.json().catch(() => ({}))) as Partial<Bill>;
      Object.assign(bill, body);
      if (body.amount !== undefined) bill.amount = round2(body.amount);
      if (body.dueDate) bill.dueDate = new Date(body.dueDate).toISOString();
      return HttpResponse.json(bill);
    }),

    http.delete(`${TENANT_API_BASE}/families/:familyId/bills/:id`, async ({ params }) => {
      await applySlowScenario();
      const dataset = getFamilyDataset(String(params.familyId));
      const idx = dataset.bills.findIndex((b) => b.id === params.id);
      if (idx === -1) return HttpResponse.json({ statusCode: 404, message: "Bill not found" }, { status: 404 });
      dataset.bills.splice(idx, 1);
      return HttpResponse.json({ message: "Bill deleted." });
    }),
  ];
}
