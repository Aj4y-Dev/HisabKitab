/**
 * Admin Workspaces (Phase 3) — Businesses and Families, backed by the
 * shared admin-billing-store.ts (seeded once, alongside Subscriptions
 * and Payments, from the live Accounts data — see fixtures/admin-
 * billing.ts). Detail responses are metadata/counts only — never
 * invoices/khata/customers/family incomes/expenses/loans, even though
 * nothing stops a handler from reaching into the tenant mock's own
 * per-business dataset; the admin panel has no business reading a
 * tenant's financial records.
 */
import { http, HttpResponse } from "msw";
import { ADMIN_API_BASE } from "./api-base";
import type { RequestHandler } from "msw";
import { getScenario } from "./scenario";
import { applySlowScenario, rotatingError, validationError } from "./scenario-responses";
import { getAdminBusinesses, getAdminFamilies, persistAdminBilling } from "./admin-billing-store";
import { appendAdminAuditLog } from "./handlers-admin-audit";
import { getAdminViewRole } from "./admin-role";
import { MOCK_ADMIN_PROFILE } from "./mock-session";
import type { AdminBusinessDetail, AdminFamilyDetail, AdminBusinessRow, AdminFamilyRow } from "@/api/admin-types";

function actorEmail(): string {
  return `${getAdminViewRole().toLowerCase().replace("_", "-")}@hisabkitab.app`;
}

function requireReason(body: unknown): string | null {
  const reason = (body as { reason?: string } | null)?.reason?.trim();
  if (!reason || reason.length < 10) return null;
  return reason;
}

function toBusinessRow(b: AdminBusinessDetail): AdminBusinessRow {
  return {
    id: b.id,
    name: b.name,
    ownerAccountId: b.ownerAccountId,
    ownerEmail: b.ownerEmail,
    planName: b.planName,
    status: b.status,
    staffCount: b.staffCount,
    productCount: b.productCount,
    createdAt: b.createdAt,
  };
}
function toFamilyRow(f: AdminFamilyDetail): AdminFamilyRow {
  return {
    id: f.id,
    name: f.name,
    ownerAccountId: f.ownerAccountId,
    ownerEmail: f.ownerEmail,
    planName: f.planName,
    status: f.status,
    memberCount: f.memberCount,
    createdAt: f.createdAt,
  };
}

function listHandler<Detail extends AdminBusinessDetail | AdminFamilyDetail, Row>(
  path: string,
  getAll: () => Detail[],
  toRow: (d: Detail) => Row,
) {
  return http.get(path, async ({ request }) => {
    await applySlowScenario();
    if (getScenario() === "errors") return rotatingError(path);

    const url = new URL(request.url);
    const page = Number(url.searchParams.get("page") ?? "1");
    const limit = Number(url.searchParams.get("limit") ?? "25");
    const status = url.searchParams.get("status");
    const planName = url.searchParams.get("planName");
    const owner = (url.searchParams.get("owner") ?? "").toLowerCase().trim();

    let rows = getAll();
    if (status) rows = rows.filter((r) => r.status === status);
    if (planName) rows = rows.filter((r) => r.planName === planName);
    if (owner) rows = rows.filter((r) => r.ownerEmail.toLowerCase().includes(owner));

    const total = rows.length;
    const start = (page - 1) * limit;
    return HttpResponse.json({ data: rows.slice(start, start + limit).map(toRow), meta: { total, page, limit } });
  });
}

export function adminWorkspacesHandlers(): RequestHandler[] {
  return [
    listHandler(`${ADMIN_API_BASE}/workspaces/businesses`, getAdminBusinesses, toBusinessRow),
    listHandler(`${ADMIN_API_BASE}/workspaces/families`, getAdminFamilies, toFamilyRow),

    http.get(`${ADMIN_API_BASE}/workspaces/businesses/:id`, async ({ params }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return rotatingError("admin-workspace-business-detail");
      const business = getAdminBusinesses().find((b) => b.id === String(params.id));
      if (!business) return HttpResponse.json({ statusCode: 404, message: "Business not found." }, { status: 404 });
      return HttpResponse.json(business);
    }),

    http.get(`${ADMIN_API_BASE}/workspaces/families/:id`, async ({ params }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return rotatingError("admin-workspace-family-detail");
      const family = getAdminFamilies().find((f) => f.id === String(params.id));
      if (!family) return HttpResponse.json({ statusCode: 404, message: "Family not found." }, { status: 404 });
      return HttpResponse.json(family);
    }),

    http.post(`${ADMIN_API_BASE}/workspaces/businesses/:id/suspend`, async ({ params, request }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return rotatingError("admin-workspace-business-suspend");
      const business = getAdminBusinesses().find((b) => b.id === String(params.id));
      if (!business) return HttpResponse.json({ statusCode: 404, message: "Business not found." }, { status: 404 });
      const reason = requireReason(await request.json().catch(() => null));
      if (!reason) return validationError({ reason: "A reason of at least 10 characters is required." });

      const before = { status: business.status, suspendedReason: business.suspendedReason };
      business.status = "SUSPENDED";
      business.suspendedAt = new Date().toISOString();
      business.suspendedReason = reason;
      business.suspendedBy = MOCK_ADMIN_PROFILE.fullName;
      business.suspendedReasonCode = null;
      persistAdminBilling();
      appendAdminAuditLog({ adminEmail: actorEmail(), action: "workspaces.suspend", targetType: "workspace", targetId: business.id, reason, before, after: { status: "SUSPENDED" } });
      return HttpResponse.json(business);
    }),

    http.post(`${ADMIN_API_BASE}/workspaces/businesses/:id/reactivate`, async ({ params, request }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return rotatingError("admin-workspace-business-reactivate");
      const business = getAdminBusinesses().find((b) => b.id === String(params.id));
      if (!business) return HttpResponse.json({ statusCode: 404, message: "Business not found." }, { status: 404 });
      const reason = requireReason(await request.json().catch(() => null));
      if (!reason) return validationError({ reason: "A reason of at least 10 characters is required." });

      const before = { status: business.status, suspendedReason: business.suspendedReason, suspendedReasonCode: business.suspendedReasonCode };
      business.status = "ACTIVE";
      business.suspendedAt = null;
      business.suspendedReason = null;
      business.suspendedBy = null;
      business.suspendedReasonCode = null;
      persistAdminBilling();
      appendAdminAuditLog({ adminEmail: actorEmail(), action: "workspaces.reactivate", targetType: "workspace", targetId: business.id, reason, before, after: { status: "ACTIVE" } });
      return HttpResponse.json(business);
    }),

    http.post(`${ADMIN_API_BASE}/workspaces/families/:id/suspend`, async ({ params, request }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return rotatingError("admin-workspace-family-suspend");
      const family = getAdminFamilies().find((f) => f.id === String(params.id));
      if (!family) return HttpResponse.json({ statusCode: 404, message: "Family not found." }, { status: 404 });
      const reason = requireReason(await request.json().catch(() => null));
      if (!reason) return validationError({ reason: "A reason of at least 10 characters is required." });

      const before = { status: family.status, suspendedReason: family.suspendedReason };
      family.status = "SUSPENDED";
      family.suspendedAt = new Date().toISOString();
      family.suspendedReason = reason;
      family.suspendedBy = MOCK_ADMIN_PROFILE.fullName;
      family.suspendedReasonCode = null;
      persistAdminBilling();
      appendAdminAuditLog({ adminEmail: actorEmail(), action: "workspaces.suspend", targetType: "workspace", targetId: family.id, reason, before, after: { status: "SUSPENDED" } });
      return HttpResponse.json(family);
    }),

    http.post(`${ADMIN_API_BASE}/workspaces/families/:id/reactivate`, async ({ params, request }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return rotatingError("admin-workspace-family-reactivate");
      const family = getAdminFamilies().find((f) => f.id === String(params.id));
      if (!family) return HttpResponse.json({ statusCode: 404, message: "Family not found." }, { status: 404 });
      const reason = requireReason(await request.json().catch(() => null));
      if (!reason) return validationError({ reason: "A reason of at least 10 characters is required." });

      const before = { status: family.status, suspendedReason: family.suspendedReason, suspendedReasonCode: family.suspendedReasonCode };
      family.status = "ACTIVE";
      family.suspendedAt = null;
      family.suspendedReason = null;
      family.suspendedBy = null;
      family.suspendedReasonCode = null;
      persistAdminBilling();
      appendAdminAuditLog({ adminEmail: actorEmail(), action: "workspaces.reactivate", targetType: "workspace", targetId: family.id, reason, before, after: { status: "ACTIVE" } });
      return HttpResponse.json(family);
    }),
  ];
}
