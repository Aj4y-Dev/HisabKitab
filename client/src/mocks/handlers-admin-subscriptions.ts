/**
 * Admin Subscriptions (Phase 3) — backed by admin-billing-store.ts (see
 * that file and fixtures/admin-billing.ts for how this, Workspaces, and
 * Payments all derive from the same seeded Accounts).
 */
import { http, HttpResponse } from "msw";
import { ADMIN_API_BASE } from "./api-base";
import type { RequestHandler } from "msw";
import { getScenario } from "./scenario";
import { applySlowScenario, rotatingError, validationError } from "./scenario-responses";
import { getAdminSubscriptions, getAdminPayments, persistAdminBilling } from "./admin-billing-store";
import { appendAdminAuditLog } from "./handlers-admin-audit";
import { getAdminViewRole } from "./admin-role";
import { MOCK_ADMIN_PROFILE } from "./mock-session";
import { daysFromNowIso } from "./fixtures/nepali";
import type { AdminSubscriptionRow, AdminSubscriptionDetail } from "@/api/admin-types";

const MAX_TRIAL_EXTENSION_DAYS = 90;

function actorEmail(): string {
  return `${getAdminViewRole().toLowerCase().replace("_", "-")}@hisabkitab.app`;
}

function requireReason(body: unknown): string | null {
  const reason = (body as { reason?: string } | null)?.reason?.trim();
  if (!reason || reason.length < 10) return null;
  return reason;
}

function toRow(s: AdminSubscriptionDetail): AdminSubscriptionRow {
  return {
    id: s.id,
    accountId: s.accountId,
    accountEmail: s.accountEmail,
    planName: s.planName,
    status: s.status,
    billingCycle: s.billingCycle,
    startsAt: s.startsAt,
    expiresAt: s.expiresAt,
    pendingDowngrade: s.pendingDowngrade,
  };
}

function withLivePayments(sub: AdminSubscriptionDetail): AdminSubscriptionDetail {
  return { ...sub, payments: getAdminPayments().filter((p) => p.subscriptionId === sub.id) };
}

export function adminSubscriptionsHandlers(): RequestHandler[] {
  return [
    http.get(`${ADMIN_API_BASE}/subscriptions`, async ({ request }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return rotatingError("admin-subscriptions-list");

      const url = new URL(request.url);
      const page = Number(url.searchParams.get("page") ?? "1");
      const limit = Number(url.searchParams.get("limit") ?? "25");
      const planName = url.searchParams.get("planName");
      const status = url.searchParams.get("status");
      const expiringWithinDays = url.searchParams.get("expiringWithinDays");

      let rows = getAdminSubscriptions().map(toRow);
      if (planName) rows = rows.filter((r) => r.planName === planName);
      if (status) rows = rows.filter((r) => r.status === status);
      if (expiringWithinDays) {
        const cutoff = Date.now() + Number(expiringWithinDays) * 24 * 60 * 60 * 1000;
        rows = rows.filter((r) => new Date(r.expiresAt).getTime() <= cutoff);
      }

      const total = rows.length;
      const start = (page - 1) * limit;
      return HttpResponse.json({ data: rows.slice(start, start + limit), meta: { total, page, limit } });
    }),

    http.get(`${ADMIN_API_BASE}/subscriptions/:id`, async ({ params }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return rotatingError("admin-subscription-detail");
      const sub = getAdminSubscriptions().find((s) => s.id === String(params.id));
      if (!sub) return HttpResponse.json({ statusCode: 404, message: "Subscription not found." }, { status: 404 });
      return HttpResponse.json(withLivePayments(sub));
    }),

    http.post(`${ADMIN_API_BASE}/subscriptions/:id/override`, async ({ params, request }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return rotatingError("admin-subscription-override");
      const sub = getAdminSubscriptions().find((s) => s.id === String(params.id));
      if (!sub) return HttpResponse.json({ statusCode: 404, message: "Subscription not found." }, { status: 404 });
      const body = (await request.json().catch(() => null)) as { reason?: string; planName?: string; expiresAt?: string } | null;
      const reason = requireReason(body);
      if (!reason) return validationError({ reason: "A reason of at least 10 characters is required." });
      if (!body?.planName || !body?.expiresAt) return validationError({ planName: "A target plan and expiry date are required." });

      const before = { planName: sub.planName, expiresAt: sub.expiresAt };
      sub.planName = body.planName;
      sub.expiresAt = body.expiresAt;
      sub.status = "active";
      sub.events = [
        ...sub.events,
        { id: `sev-override-${Date.now()}`, type: "ADMIN_OVERRIDE", metadata: { adminName: MOCK_ADMIN_PROFILE.fullName, reason, before, after: { planName: body.planName, expiresAt: body.expiresAt } }, createdAt: new Date().toISOString() },
      ];
      persistAdminBilling();
      appendAdminAuditLog({ adminEmail: actorEmail(), action: "subscriptions.override", targetType: "subscription", targetId: sub.id, reason, before, after: { planName: sub.planName, expiresAt: sub.expiresAt } });
      return HttpResponse.json(withLivePayments(sub));
    }),

    http.post(`${ADMIN_API_BASE}/subscriptions/:id/extend-trial`, async ({ params, request }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return rotatingError("admin-subscription-extend-trial");
      const sub = getAdminSubscriptions().find((s) => s.id === String(params.id));
      if (!sub) return HttpResponse.json({ statusCode: 404, message: "Subscription not found." }, { status: 404 });
      const body = (await request.json().catch(() => null)) as { reason?: string; days?: number } | null;
      const reason = requireReason(body);
      if (!reason) return validationError({ reason: "A reason of at least 10 characters is required." });
      const days = Number(body?.days);
      if (!Number.isFinite(days) || days <= 0 || days > MAX_TRIAL_EXTENSION_DAYS) {
        return validationError({ days: `Enter a number of days between 1 and ${MAX_TRIAL_EXTENSION_DAYS}.` });
      }

      const before = { expiresAt: sub.expiresAt };
      sub.expiresAt = daysFromNowIso(days + Math.ceil((new Date(sub.expiresAt).getTime() - Date.now()) / 86_400_000));
      sub.events = [
        ...sub.events,
        { id: `sev-extend-${Date.now()}`, type: "TRIAL_EXTENDED", metadata: { adminName: MOCK_ADMIN_PROFILE.fullName, reason, days, before, after: { expiresAt: sub.expiresAt } }, createdAt: new Date().toISOString() },
      ];
      persistAdminBilling();
      appendAdminAuditLog({ adminEmail: actorEmail(), action: "subscriptions.extend_trial", targetType: "subscription", targetId: sub.id, reason, before, after: { expiresAt: sub.expiresAt } });
      return HttpResponse.json(withLivePayments(sub));
    }),

    http.post(`${ADMIN_API_BASE}/subscriptions/:id/cancel`, async ({ params, request }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return rotatingError("admin-subscription-cancel");
      const sub = getAdminSubscriptions().find((s) => s.id === String(params.id));
      if (!sub) return HttpResponse.json({ statusCode: 404, message: "Subscription not found." }, { status: 404 });
      const reason = requireReason(await request.json().catch(() => null));
      if (!reason) return validationError({ reason: "A reason of at least 10 characters is required." });

      const before = { planName: sub.planName, status: sub.status };
      const previousPlan = sub.planName;
      sub.planName = "Free";
      sub.status = "active";
      sub.pendingDowngrade = null;
      sub.events = [
        ...sub.events,
        { id: `sev-cancel-${Date.now()}`, type: "CANCELLED", metadata: { adminName: MOCK_ADMIN_PROFILE.fullName, reason, previousPlan }, createdAt: new Date().toISOString() },
      ];
      persistAdminBilling();
      appendAdminAuditLog({ adminEmail: actorEmail(), action: "subscriptions.cancel", targetType: "subscription", targetId: sub.id, reason, before, after: { planName: "Free", status: "active" } });
      return HttpResponse.json(withLivePayments(sub));
    }),
  ];
}
