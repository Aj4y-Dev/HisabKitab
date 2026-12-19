/**
 * Admin Plans (Phase 3) — SUPER_ADMIN-only create/edit/deactivate;
 * BILLING gets read-only list access (matrix.ts). `subscriptionCount`
 * is always overlaid live from the Subscriptions store rather than
 * trusted from the seed, so "deactivate blocked" and the impact-preview
 * endpoint both see real numbers.
 *
 * The entitlement keys here (maxBusinesses/maxStaffPerBusiness/
 * maxProductsPerBusiness/maxInvoicesPerMonth) only partially line up
 * with what AdminAccountDetail.usage actually tracks (businesses/staff/
 * products — no per-account invoice count exists anywhere in this mock),
 * so the impact-preview endpoint's overage count for
 * "maxInvoicesPerMonth" is always 0 — flagged in its response via
 * `trackedEntitlements` rather than silently fabricated.
 */
import { http, HttpResponse } from "msw";
import { ADMIN_API_BASE } from "./api-base";
import type { RequestHandler } from "msw";
import { getScenario } from "./scenario";
import { applySlowScenario, rotatingError, validationError } from "./scenario-responses";
import { loadJSON, debouncedSave, ADMIN_PLANS_KEY } from "./mock-db";
import { seedAdminPlans } from "./fixtures/admin-plans";
import { getAdminSubscriptions } from "./admin-billing-store";
import { getAdminAccountsSnapshot } from "./handlers-admin-accounts";
import { appendAdminAuditLog } from "./handlers-admin-audit";
import { getAdminViewRole } from "./admin-role";
import type { AdminPlanRow, AdminPlanEntitlement, AdminPlanFeature } from "@/api/admin-types";

const USAGE_KEY_BY_ENTITLEMENT: Record<string, "businesses" | "staff" | "products"> = {
  maxBusinesses: "businesses",
  maxStaffPerBusiness: "staff",
  maxProductsPerBusiness: "products",
};
const TRACKED_ENTITLEMENTS = Object.keys(USAGE_KEY_BY_ENTITLEMENT);

const plans: AdminPlanRow[] = loadJSON<AdminPlanRow[]>(ADMIN_PLANS_KEY) ?? seedAdminPlans();
const persistPlans = debouncedSave(ADMIN_PLANS_KEY, () => plans);

function actorEmail(): string {
  return `${getAdminViewRole().toLowerCase().replace("_", "-")}@hisabkitab.app`;
}

function requireReason(body: unknown): string | null {
  const reason = (body as { reason?: string } | null)?.reason?.trim();
  if (!reason || reason.length < 10) return null;
  return reason;
}

function withLiveSubscriberCount(plan: AdminPlanRow): AdminPlanRow {
  const subscriptionCount = getAdminSubscriptions().filter((s) => s.planName === plan.name && s.status !== "cancelled").length;
  return { ...plan, subscriptionCount };
}

export function adminPlansHandlers(): RequestHandler[] {
  return [
    http.get(`${ADMIN_API_BASE}/plans`, async () => {
      await applySlowScenario();
      if (getScenario() === "errors") return rotatingError("admin-plans-list");
      return HttpResponse.json(plans.map(withLiveSubscriberCount));
    }),

    http.get(`${ADMIN_API_BASE}/plans/:id`, async ({ params }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return rotatingError("admin-plan-detail");
      const plan = plans.find((p) => p.id === String(params.id));
      if (!plan) return HttpResponse.json({ statusCode: 404, message: "Plan not found." }, { status: 404 });
      return HttpResponse.json(withLiveSubscriberCount(plan));
    }),

    http.post(`${ADMIN_API_BASE}/plans`, async ({ request }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return rotatingError("admin-plan-create");
      const body = (await request.json().catch(() => null)) as Partial<AdminPlanRow> | null;
      if (!body?.name || typeof body.priceMonthly !== "number" || typeof body.priceYearly !== "number") {
        return validationError({ name: "Name and both prices are required." });
      }
      const plan: AdminPlanRow = {
        id: `plan-${body.name.toLowerCase().replace(/\s+/g, "-")}-${Date.now()}`,
        type: "basic",
        name: body.name,
        priceMonthly: body.priceMonthly,
        priceYearly: body.priceYearly,
        isActive: true,
        isPublic: body.isPublic ?? false,
        subscriptionCount: 0,
        entitlements: body.entitlements ?? [],
        features: body.features ?? [],
      };
      plans.push(plan);
      persistPlans();
      appendAdminAuditLog({ adminEmail: actorEmail(), action: "plans.create", targetType: "plan", targetId: plan.id, after: { name: plan.name, priceMonthly: plan.priceMonthly, priceYearly: plan.priceYearly } });
      return HttpResponse.json(plan, { status: 201 });
    }),

    http.post(`${ADMIN_API_BASE}/plans/:id/preview-impact`, async ({ params, request }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return rotatingError("admin-plan-preview-impact");
      const plan = plans.find((p) => p.id === String(params.id));
      if (!plan) return HttpResponse.json({ statusCode: 404, message: "Plan not found." }, { status: 404 });
      const body = (await request.json().catch(() => null)) as { entitlements?: AdminPlanEntitlement[] } | null;
      const proposed = body?.entitlements ?? plan.entitlements;

      const activeSubscriberCount = getAdminSubscriptions().filter((s) => s.planName === plan.name && s.status !== "cancelled").length;
      const accounts = getAdminAccountsSnapshot().filter((a) => a.planName === plan.name);

      const overageByEntitlement: Record<string, number> = {};
      for (const ent of proposed) {
        const usageKey = USAGE_KEY_BY_ENTITLEMENT[ent.key];
        if (!usageKey) {
          overageByEntitlement[ent.key] = 0;
          continue;
        }
        overageByEntitlement[ent.key] =
          ent.limit === -1 ? 0 : accounts.filter((a) => a.usage[usageKey] && a.usage[usageKey].used > ent.limit).length;
      }

      return HttpResponse.json({ activeSubscriberCount, overageByEntitlement, trackedEntitlements: TRACKED_ENTITLEMENTS });
    }),

    http.patch(`${ADMIN_API_BASE}/plans/:id`, async ({ params, request }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return rotatingError("admin-plan-update");
      const plan = plans.find((p) => p.id === String(params.id));
      if (!plan) return HttpResponse.json({ statusCode: 404, message: "Plan not found." }, { status: 404 });
      const body = (await request.json().catch(() => null)) as {
        reason?: string;
        priceMonthly?: number;
        priceYearly?: number;
        entitlements?: AdminPlanEntitlement[];
        features?: AdminPlanFeature[];
        isPublic?: boolean;
      } | null;
      const reason = requireReason(body);
      if (!reason) return validationError({ reason: "A reason of at least 10 characters is required." });

      const before = { priceMonthly: plan.priceMonthly, priceYearly: plan.priceYearly, entitlements: plan.entitlements, features: plan.features, isPublic: plan.isPublic };
      if (typeof body?.priceMonthly === "number") plan.priceMonthly = body.priceMonthly;
      if (typeof body?.priceYearly === "number") plan.priceYearly = body.priceYearly;
      if (body?.entitlements) plan.entitlements = body.entitlements;
      if (body?.features) plan.features = body.features;
      if (typeof body?.isPublic === "boolean") plan.isPublic = body.isPublic;
      persistPlans();
      appendAdminAuditLog({ adminEmail: actorEmail(), action: "plans.update", targetType: "plan", targetId: plan.id, reason, before, after: { priceMonthly: plan.priceMonthly, priceYearly: plan.priceYearly, entitlements: plan.entitlements, features: plan.features, isPublic: plan.isPublic } });
      return HttpResponse.json(withLiveSubscriberCount(plan));
    }),

    http.post(`${ADMIN_API_BASE}/plans/:id/deactivate`, async ({ params, request }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return rotatingError("admin-plan-deactivate");
      const plan = plans.find((p) => p.id === String(params.id));
      if (!plan) return HttpResponse.json({ statusCode: 404, message: "Plan not found." }, { status: 404 });
      const reason = requireReason(await request.json().catch(() => null));
      if (!reason) return validationError({ reason: "A reason of at least 10 characters is required." });

      const activeSubscriberCount = getAdminSubscriptions().filter((s) => s.planName === plan.name && s.status !== "cancelled").length;
      if (activeSubscriberCount > 0) {
        return HttpResponse.json(
          { statusCode: 409, message: `Can't deactivate "${plan.name}" — ${activeSubscriberCount} active subscription(s) still use it. Move them to another plan first.` },
          { status: 409 },
        );
      }

      const before = { isActive: plan.isActive };
      plan.isActive = false;
      persistPlans();
      appendAdminAuditLog({ adminEmail: actorEmail(), action: "plans.deactivate", targetType: "plan", targetId: plan.id, reason, before, after: { isActive: false } });
      return HttpResponse.json(withLiveSubscriberCount(plan));
    }),
  ];
}
