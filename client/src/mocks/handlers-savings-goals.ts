/**
 * Family savings goals — matches the real generated `savings-goals.ts`
 * client (create/list/one/update/remove + the real `.../status` action)
 * plus `goal-contributions.ts`'s own create/remove routes, which are
 * keyed only by `goalId` (`/goals/:goalId/contributions`, no familyId in
 * the path) — resolved via family-dataset.ts's findDatasetByGoalId.
 *
 * A contribution directly adjusts `currentBalance` on the goal (push on
 * create, "reverses balance" on remove per the spec) since the real
 * SavingsGoal model embeds `contributions` rather than exposing a
 * separate list endpoint for them.
 */
import { http, HttpResponse } from "msw";
import { TENANT_API_BASE } from "./api-base";
import type { RequestHandler } from "msw";
import type { SavingsGoal } from "@/api/generated/models/savingsGoal";
import type { GoalContribution } from "@/api/generated/models/goalContribution";
import { getFamilyDataset, nextFamilyMockId, findDatasetByGoalId } from "./family-dataset";
import { getFamilyViewer, visibleSavingsGoals } from "./family-privacy";
import { getScenario } from "./scenario";
import { applySlowScenario, rotatingError, validationError } from "./scenario-responses";

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function savingsGoalsHandlers(): RequestHandler[] {
  return [
    http.get(`${TENANT_API_BASE}/families/:familyId/savings-goals`, async ({ params }) => {
      await applySlowScenario();
      const scenario = getScenario();
      if (scenario === "errors") return rotatingError("savings-goals-list");
      const dataset = getFamilyDataset(String(params.familyId));
      const viewer = getFamilyViewer(dataset);
      return HttpResponse.json(scenario === "empty" ? [] : visibleSavingsGoals(dataset.savingsGoals, viewer));
    }),

    http.get(`${TENANT_API_BASE}/families/:familyId/savings-goals/:id`, async ({ params }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return rotatingError("savings-goal-one");
      const dataset = getFamilyDataset(String(params.familyId));
      const goal = dataset.savingsGoals.find((g) => g.id === params.id);
      if (!goal) return HttpResponse.json({ statusCode: 404, message: "Savings goal not found" }, { status: 404 });
      return HttpResponse.json(goal);
    }),

    http.post(`${TENANT_API_BASE}/families/:familyId/savings-goals`, async ({ params, request }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return validationError({ targetAmount: "Enter a target amount greater than 0." });
      const dataset = getFamilyDataset(String(params.familyId));
      const body = (await request.json().catch(() => ({}))) as Partial<SavingsGoal>;
      if (!body.name?.trim()) return validationError({ name: "Enter a goal name." });
      if (!body.targetAmount || body.targetAmount <= 0) return validationError({ targetAmount: "Enter a target amount greater than 0." });

      const goal: SavingsGoal = {
        id: nextFamilyMockId("fgoal"),
        familyId: String(params.familyId),
        name: body.name.trim(),
        type: body.type || "Other",
        ownerId: body.ownerId ?? null,
        targetAmount: round2(body.targetAmount),
        currentBalance: 0,
        expectedDate: body.expectedDate ? new Date(body.expectedDate).toISOString() : new Date().toISOString(),
        status: "ACTIVE",
        contributions: [],
      };
      dataset.savingsGoals.push(goal);
      return HttpResponse.json(goal, { status: 201 });
    }),

    http.patch(`${TENANT_API_BASE}/families/:familyId/savings-goals/:id/status`, async ({ params, request }) => {
      await applySlowScenario();
      const dataset = getFamilyDataset(String(params.familyId));
      const goal = dataset.savingsGoals.find((g) => g.id === params.id);
      if (!goal) return HttpResponse.json({ statusCode: 404, message: "Savings goal not found" }, { status: 404 });
      const body = (await request.json().catch(() => ({}))) as { status?: SavingsGoal["status"] };
      if (!body.status) return validationError({ status: "Choose a status." });
      goal.status = body.status;
      return HttpResponse.json(goal);
    }),

    http.patch(`${TENANT_API_BASE}/families/:familyId/savings-goals/:id`, async ({ params, request }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return validationError({ targetAmount: "Enter a valid target amount." });
      const dataset = getFamilyDataset(String(params.familyId));
      const goal = dataset.savingsGoals.find((g) => g.id === params.id);
      if (!goal) return HttpResponse.json({ statusCode: 404, message: "Savings goal not found" }, { status: 404 });
      const body = (await request.json().catch(() => ({}))) as Partial<SavingsGoal>;
      Object.assign(goal, body);
      if (body.targetAmount !== undefined) goal.targetAmount = round2(body.targetAmount);
      return HttpResponse.json(goal);
    }),

    http.delete(`${TENANT_API_BASE}/families/:familyId/savings-goals/:id`, async ({ params }) => {
      await applySlowScenario();
      const dataset = getFamilyDataset(String(params.familyId));
      const idx = dataset.savingsGoals.findIndex((g) => g.id === params.id);
      if (idx === -1) return HttpResponse.json({ statusCode: 404, message: "Savings goal not found" }, { status: 404 });
      dataset.savingsGoals.splice(idx, 1);
      return HttpResponse.json({ message: "Savings goal deleted." });
    }),

    http.get(`${TENANT_API_BASE}/goals/:goalId/contributions`, async ({ params }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return rotatingError("goal-contributions-list");
      const dataset = findDatasetByGoalId(String(params.goalId));
      const goal = dataset?.savingsGoals.find((g) => g.id === params.goalId);
      if (!goal) return HttpResponse.json({ statusCode: 404, message: "Savings goal not found" }, { status: 404 });
      return HttpResponse.json(goal.contributions);
    }),

    http.post(`${TENANT_API_BASE}/goals/:goalId/contributions`, async ({ params, request }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return validationError({ amount: "Enter a contribution amount greater than 0." });
      const dataset = findDatasetByGoalId(String(params.goalId));
      const goal = dataset?.savingsGoals.find((g) => g.id === params.goalId);
      if (!dataset || !goal) return HttpResponse.json({ statusCode: 404, message: "Savings goal not found" }, { status: 404 });
      const body = (await request.json().catch(() => ({}))) as Partial<GoalContribution>;
      if (!body.memberId) return validationError({ memberId: "Select who's contributing." });
      if (!body.amount || body.amount <= 0) return validationError({ amount: "Enter a contribution amount greater than 0." });

      const contribution: GoalContribution = {
        id: nextFamilyMockId("fcontrib"),
        goalId: goal.id,
        memberId: body.memberId,
        amount: round2(body.amount),
        date: body.date ? new Date(body.date).toISOString() : new Date().toISOString(),
      };
      goal.contributions.unshift(contribution);
      goal.currentBalance = round2(goal.currentBalance + contribution.amount);
      if (goal.currentBalance >= goal.targetAmount && goal.status === "ACTIVE") goal.status = "COMPLETED";
      return HttpResponse.json(contribution, { status: 201 });
    }),

    http.delete(`${TENANT_API_BASE}/goals/:goalId/contributions/:id`, async ({ params }) => {
      await applySlowScenario();
      const dataset = findDatasetByGoalId(String(params.goalId));
      const goal = dataset?.savingsGoals.find((g) => g.id === params.goalId);
      if (!dataset || !goal) return HttpResponse.json({ statusCode: 404, message: "Savings goal not found" }, { status: 404 });
      const idx = goal.contributions.findIndex((c) => c.id === params.id);
      if (idx === -1) return HttpResponse.json({ statusCode: 404, message: "Contribution not found" }, { status: 404 });
      const [removed] = goal.contributions.splice(idx, 1);
      goal.currentBalance = Math.max(0, round2(goal.currentBalance - removed.amount));
      if (goal.status === "COMPLETED" && goal.currentBalance < goal.targetAmount) goal.status = "ACTIVE";
      return HttpResponse.json({ message: "Contribution removed." });
    }),
  ];
}
