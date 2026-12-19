/**
 * Family allowances — matches the real generated `allowances.ts` client
 * exactly (create/list/one/update/remove). Validation: parent and child
 * must be different members, and the child must actually have role
 * "child" — enforced here since the real CreateAllowanceDto has no way
 * to express that constraint.
 */
import { http, HttpResponse } from "msw";
import { TENANT_API_BASE } from "./api-base";
import type { RequestHandler } from "msw";
import type { Allowance } from "@/api/generated/models/allowance";
import { getFamilyDataset, nextFamilyMockId } from "./family-dataset";
import { getFamilyViewer, visibleAllowances } from "./family-privacy";
import { getScenario } from "./scenario";
import { applySlowScenario, rotatingError, validationError } from "./scenario-responses";

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function allowancesHandlers(): RequestHandler[] {
  return [
    http.get(`${TENANT_API_BASE}/families/:familyId/allowances`, async ({ params }) => {
      await applySlowScenario();
      const scenario = getScenario();
      if (scenario === "errors") return rotatingError("allowances-list");
      const dataset = getFamilyDataset(String(params.familyId));
      const viewer = getFamilyViewer(dataset);
      return HttpResponse.json(scenario === "empty" ? [] : visibleAllowances(dataset.allowances, viewer));
    }),

    http.get(`${TENANT_API_BASE}/families/:familyId/allowances/:id`, async ({ params }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return rotatingError("allowance-one");
      const dataset = getFamilyDataset(String(params.familyId));
      const allowance = dataset.allowances.find((a) => a.id === params.id);
      if (!allowance) return HttpResponse.json({ statusCode: 404, message: "Allowance not found" }, { status: 404 });
      return HttpResponse.json(allowance);
    }),

    http.post(`${TENANT_API_BASE}/families/:familyId/allowances`, async ({ params, request }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return validationError({ amount: "Enter an amount greater than 0." });
      const dataset = getFamilyDataset(String(params.familyId));
      const body = (await request.json().catch(() => ({}))) as Partial<Allowance>;
      if (!body.childId) return validationError({ childId: "Select a child." });
      if (!body.parentId) return validationError({ parentId: "Select a parent." });
      if (body.childId === body.parentId) return validationError({ childId: "The child and parent must be different members." });
      const child = dataset.members.find((m) => m.id === body.childId);
      if (!child || child.role !== "child") return validationError({ childId: "Select a member whose role is Child." });
      if (!body.amount || body.amount <= 0) return validationError({ amount: "Enter an amount greater than 0." });
      if (!body.period) return validationError({ period: "Choose a period." });
      if (!body.startDate) return validationError({ startDate: "Pick a start date." });

      const allowance: Allowance = {
        id: nextFamilyMockId("fallow"),
        familyId: String(params.familyId),
        childId: body.childId,
        parentId: body.parentId,
        amount: round2(body.amount),
        period: body.period,
        spendingLimit: body.spendingLimit ?? null,
        startDate: new Date(body.startDate).toISOString(),
      };
      dataset.allowances.push(allowance);
      return HttpResponse.json(allowance, { status: 201 });
    }),

    http.patch(`${TENANT_API_BASE}/families/:familyId/allowances/:id`, async ({ params, request }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return validationError({ amount: "Enter a valid amount." });
      const dataset = getFamilyDataset(String(params.familyId));
      const allowance = dataset.allowances.find((a) => a.id === params.id);
      if (!allowance) return HttpResponse.json({ statusCode: 404, message: "Allowance not found" }, { status: 404 });
      const body = (await request.json().catch(() => ({}))) as Partial<Allowance>;
      if (body.childId && body.parentId && body.childId === body.parentId) {
        return validationError({ childId: "The child and parent must be different members." });
      }
      Object.assign(allowance, body);
      if (body.amount !== undefined) allowance.amount = round2(body.amount);
      return HttpResponse.json(allowance);
    }),

    http.delete(`${TENANT_API_BASE}/families/:familyId/allowances/:id`, async ({ params }) => {
      await applySlowScenario();
      const dataset = getFamilyDataset(String(params.familyId));
      const idx = dataset.allowances.findIndex((a) => a.id === params.id);
      if (idx === -1) return HttpResponse.json({ statusCode: 404, message: "Allowance not found" }, { status: 404 });
      dataset.allowances.splice(idx, 1);
      return HttpResponse.json({ message: "Allowance deleted." });
    }),
  ];
}
