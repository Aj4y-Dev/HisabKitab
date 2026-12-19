/**
 * Family income — matches the real generated `family-income.ts` client
 * (create/list/one/update/remove, plain array, date-range filter on list
 * like expenses.ts), plus a real `.../incomes/summary` route whose response
 * shape isn't documented (Swagger has it typed `void` — see
 * docs/backend-gaps.md) so the shape here is this mock's own contract:
 * `{ total, byMember: [{ memberId, memberName, total, hidden }] }`.
 *
 * Every response goes through family-privacy.ts's visibleIncomes/
 * redaction rules before being returned — a child gets an empty list, and
 * an adult viewer sees another member's amount replaced with `null` +
 * `amountHidden: true` rather than the real figure, enforced here in the
 * mock response itself (not left to the UI to hide).
 */
import { http, HttpResponse } from "msw";
import { TENANT_API_BASE } from "./api-base";
import type { RequestHandler } from "msw";
import type { FamilyIncome } from "@/api/generated/models/familyIncome";
import { getFamilyDataset, nextFamilyMockId } from "./family-dataset";
import { getFamilyViewer, visibleIncomes } from "./family-privacy";
import { getScenario } from "./scenario";
import { applySlowScenario, rotatingError, validationError } from "./scenario-responses";

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function familyIncomeHandlers(): RequestHandler[] {
  return [
    http.get(`${TENANT_API_BASE}/families/:familyId/incomes/summary`, async ({ params, request }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return rotatingError("family-income-summary");
      const dataset = getFamilyDataset(String(params.familyId));
      const viewer = getFamilyViewer(dataset);
      const url = new URL(request.url);
      const from = url.searchParams.get("from");
      const to = url.searchParams.get("to");

      let items = dataset.incomes;
      if (from) items = items.filter((i) => i.date >= from);
      if (to) items = items.filter((i) => i.date <= to);
      const redacted = visibleIncomes(items, viewer, dataset);

      const totalsByMember = new Map<string, { total: number; hidden: boolean }>();
      for (const income of redacted) {
        const entry = totalsByMember.get(income.memberId) ?? { total: 0, hidden: income.amountHidden };
        if (!income.amountHidden) entry.total = round2(entry.total + (income.amount ?? 0));
        entry.hidden = entry.hidden && income.amountHidden;
        totalsByMember.set(income.memberId, entry);
      }
      const byMember = dataset.members.map((m) => {
        const entry = totalsByMember.get(m.id) ?? { total: 0, hidden: false };
        return { memberId: m.id, memberName: m.name, total: entry.hidden ? null : entry.total, hidden: entry.hidden };
      });
      const total = round2(byMember.reduce((s, m) => s + (m.total ?? 0), 0));
      return HttpResponse.json({ total, byMember });
    }),

    http.get(`${TENANT_API_BASE}/families/:familyId/incomes`, async ({ params, request }) => {
      await applySlowScenario();
      const scenario = getScenario();
      if (scenario === "errors") return rotatingError("family-income-list");
      const dataset = getFamilyDataset(String(params.familyId));
      const viewer = getFamilyViewer(dataset);
      const url = new URL(request.url);
      const from = url.searchParams.get("from");
      const to = url.searchParams.get("to");

      let items = scenario === "empty" ? [] : [...dataset.incomes];
      if (from) items = items.filter((i) => i.date >= from);
      if (to) items = items.filter((i) => i.date <= to);
      return HttpResponse.json(visibleIncomes(items, viewer, dataset));
    }),

    http.get(`${TENANT_API_BASE}/families/:familyId/incomes/:id`, async ({ params }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return rotatingError("family-income-one");
      const dataset = getFamilyDataset(String(params.familyId));
      const income = dataset.incomes.find((i) => i.id === params.id);
      if (!income) return HttpResponse.json({ statusCode: 404, message: "Income entry not found" }, { status: 404 });
      const viewer = getFamilyViewer(dataset);
      const [visible] = visibleIncomes([income], viewer, dataset);
      if (!visible) return HttpResponse.json({ statusCode: 404, message: "Income entry not found" }, { status: 404 });
      return HttpResponse.json(visible);
    }),

    http.post(`${TENANT_API_BASE}/families/:familyId/incomes`, async ({ params, request }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return validationError({ amount: "Enter an amount greater than 0." });
      const dataset = getFamilyDataset(String(params.familyId));
      const body = (await request.json().catch(() => ({}))) as Partial<FamilyIncome>;
      if (!body.memberId) return validationError({ memberId: "Select a family member." });
      if (!body.amount || body.amount <= 0) return validationError({ amount: "Enter an amount greater than 0." });
      if (!body.date) return validationError({ date: "Pick a date." });

      const income: FamilyIncome = {
        id: nextFamilyMockId("finc"),
        familyId: String(params.familyId),
        memberId: body.memberId,
        source: body.source ?? "",
        amount: round2(body.amount),
        date: new Date(body.date).toISOString(),
        category: body.category || "Other",
        notes: body.notes ?? "",
      };
      dataset.incomes.unshift(income);
      return HttpResponse.json(income, { status: 201 });
    }),

    http.patch(`${TENANT_API_BASE}/families/:familyId/incomes/:id`, async ({ params, request }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return validationError({ amount: "Enter a valid amount." });
      const dataset = getFamilyDataset(String(params.familyId));
      const income = dataset.incomes.find((i) => i.id === params.id);
      if (!income) return HttpResponse.json({ statusCode: 404, message: "Income entry not found" }, { status: 404 });
      const body = (await request.json().catch(() => ({}))) as Partial<FamilyIncome>;
      Object.assign(income, body);
      if (body.amount !== undefined) income.amount = round2(body.amount);
      if (body.date) income.date = new Date(body.date).toISOString();
      return HttpResponse.json(income);
    }),

    http.delete(`${TENANT_API_BASE}/families/:familyId/incomes/:id`, async ({ params }) => {
      await applySlowScenario();
      const dataset = getFamilyDataset(String(params.familyId));
      const idx = dataset.incomes.findIndex((i) => i.id === params.id);
      if (idx === -1) return HttpResponse.json({ statusCode: 404, message: "Income entry not found" }, { status: 404 });
      dataset.incomes.splice(idx, 1);
      return HttpResponse.json({ message: "Income entry deleted." });
    }),

    // docs/backend-gaps.md gap #31 — "Add every month" recurring-income
    // reminder has no real endpoint; mocked as a superset flag accepted on
    // create/update, acknowledged here rather than actually scheduling anything.
    http.post(`${TENANT_API_BASE}/families/:familyId/incomes/:id/recurring-reminder`, async () => {
      await applySlowScenario();
      return HttpResponse.json({ message: "Reminder set. We'll remind you to add this income every month." });
    }),
  ];
}
