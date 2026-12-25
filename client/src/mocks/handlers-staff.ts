/**
 * Staff — CRUD matches the real generated `staff.ts` client exactly
 * (create/list/one/update/remove, plain array). The invite flow
 * (docs/backend-gaps.md gap #2: invite/resend/accept) is real but not in
 * the generated client yet, so those three routes are hand-mocked here
 * too. Permissions editing has no documented real endpoint at all — the
 * mock accepts a `permissions` array on the same PATCH /staff/:id as a
 * superset of the real `UpdateStaffDto`, same pattern as invoices' old
 * items gap.
 */
import { http, HttpResponse } from "msw";
import { TENANT_API_BASE } from "./api-base";
import type { RequestHandler } from "msw";
import type { Staff } from "@/api/generated/models/staff";
import type { Permission } from "@/api/generated/models/permission";
import { findStaffAcrossBusinesses, getDataset, nextMockId } from "./business-dataset";
import { getScenario } from "./scenario";
import { applySlowScenario, conflictError, planLimitReachedError, rotatingError, validationError } from "./scenario-responses";
import { ROLE_PRESETS, type RolePreset } from "@/features/staff/role-presets";
import { createInviteToken } from "./handlers-invites";
import { getBusinessName } from "./handlers";
import { MOCK_AUTH_USER } from "./mock-session";

const CATALOG_RESOURCES: { key: string; actions: string[] }[] = [
  { key: "products", actions: ["view", "create", "edit", "delete"] },
  { key: "categories", actions: ["view", "create", "edit", "delete"] },
  { key: "stock", actions: ["view", "create"] },
  { key: "invoices", actions: ["view", "create", "edit", "delete", "edit_price", "cancel"] },
  { key: "khata", actions: ["view", "adjust"] },
  { key: "purchases", actions: ["view", "create", "edit"] },
  { key: "customers", actions: ["view", "create", "edit"] },
  { key: "suppliers", actions: ["view", "create", "edit", "adjust"] },
  { key: "expenses", actions: ["view", "create", "edit"] },
  { key: "reports", actions: ["view"] },
  { key: "staff", actions: ["view", "create", "edit", "delete"] },
  { key: "settings", actions: ["view", "edit"] },
];

function flattenRole(staffId: string, role: string): Permission[] {
  const granted = ROLE_PRESETS[role as RolePreset] ?? ROLE_PRESETS.Custom;
  const rows: Permission[] = [];
  for (const resource of CATALOG_RESOURCES) {
    const grantedActions = new Set(granted[resource.key] ?? []);
    for (const action of resource.actions) {
      rows.push({ id: nextMockId("perm"), staffId, resource: resource.key, action, granted: grantedActions.has(action) });
    }
  }
  return rows;
}

export function staffHandlers(): RequestHandler[] {
  return [
    http.get(`${TENANT_API_BASE}/businesses/:businessId/staff`, async ({ params }) => {
      await applySlowScenario();
      const scenario = getScenario();
      if (scenario === "errors") return rotatingError("staff-list");
      const dataset = getDataset(String(params.businessId));
      return HttpResponse.json(scenario === "empty" ? [] : dataset.staff);
    }),

    http.get(`${TENANT_API_BASE}/businesses/:businessId/staff/:id`, async ({ params }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return rotatingError("staff-one");
      const dataset = getDataset(String(params.businessId));
      const member = dataset.staff.find((s) => s.id === params.id);
      if (!member) return HttpResponse.json({ statusCode: 404, message: "Staff member not found" }, { status: 404 });
      return HttpResponse.json(member);
    }),

    http.post(`${TENANT_API_BASE}/businesses/:businessId/staff`, async ({ params, request }) => {
      await applySlowScenario();
      const scenario = getScenario();
      if (scenario === "errors") return validationError({ name: "Enter a name." });
      if (scenario === "plan-limit") return planLimitReachedError("staff", 5, 5);
      const businessId = String(params.businessId);
      const dataset = getDataset(businessId);
      const body = (await request.json().catch(() => ({}))) as Partial<Staff>;
      if (!body.name?.trim()) return validationError({ name: "Enter a name." });

      const staffId = nextMockId("staff");
      const role = body.role || "Cashier";
      const member: Staff = {
        id: staffId,
        businessId,
        accountId: null,
        name: body.name.trim(),
        phone: body.phone ?? "",
        email: body.email ?? "",
        role,
        status: body.status ?? "ACTIVE",
        permissions: flattenRole(staffId, role),
        joinedAt: new Date().toISOString(),
      };
      dataset.staff.push(member);
      return HttpResponse.json(member, { status: 201 });
    }),

    http.patch(`${TENANT_API_BASE}/businesses/:businessId/staff/:id`, async ({ params, request }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return validationError({ name: "Enter a valid name." });
      const dataset = getDataset(String(params.businessId));
      const member = dataset.staff.find((s) => s.id === params.id);
      if (!member) return HttpResponse.json({ statusCode: 404, message: "Staff member not found" }, { status: 404 });
      if (member.role === "Owner") return conflictError("The owner's access can't be edited.");

      const body = (await request.json().catch(() => ({}))) as Partial<Staff> & {
        permissions?: { resource: string; action: string; granted: boolean }[];
      };
      if (body.name !== undefined) member.name = body.name;
      if (body.phone !== undefined) member.phone = body.phone;
      if (body.email !== undefined) member.email = body.email;
      if (body.status !== undefined) member.status = body.status;
      if (body.role !== undefined && body.role !== member.role) {
        member.role = body.role;
        member.permissions = flattenRole(member.id, body.role);
      }
      if (body.permissions) {
        member.permissions = body.permissions.map((p) => ({ ...p, id: nextMockId("perm"), staffId: member.id }));
        member.role = "Custom";
      }
      return HttpResponse.json(member);
    }),

    http.delete(`${TENANT_API_BASE}/businesses/:businessId/staff/:id`, async ({ params }) => {
      await applySlowScenario();
      const dataset = getDataset(String(params.businessId));
      const idx = dataset.staff.findIndex((s) => s.id === params.id);
      if (idx === -1) return HttpResponse.json({ statusCode: 404, message: "Staff member not found" }, { status: 404 });
      if (dataset.staff[idx].role === "Owner") return conflictError("The owner can't be removed.");
      dataset.staff.splice(idx, 1);
      return HttpResponse.json({ message: "Staff member removed." });
    }),

    // docs/backend-gaps.md gap #2 — real, but not in the generated client yet.
    http.post(`${TENANT_API_BASE}/businesses/:businessId/staff/invite`, async ({ params, request }) => {
      await applySlowScenario();
      const scenario = getScenario();
      if (scenario === "errors") return validationError({ email: "Enter an email or phone number." });
      if (scenario === "plan-limit") return planLimitReachedError("staff", 5, 5);
      const businessId = String(params.businessId);
      const dataset = getDataset(businessId);
      const body = (await request.json().catch(() => ({}))) as { email?: string; phone?: string; role?: string };
      if (!body.email?.trim() && !body.phone?.trim()) {
        return validationError({ email: "Enter an email or phone number." });
      }
      const role = body.role || "Cashier";
      const staffId = nextMockId("staff");
      const invitedAt = new Date().toISOString();
      const member: Staff = {
        id: staffId,
        businessId,
        accountId: null,
        name: body.email || body.phone || "Pending invite",
        phone: body.phone ?? "",
        email: body.email ?? "",
        role,
        status: "INVITED",
        permissions: flattenRole(staffId, role),
        joinedAt: invitedAt,
      };
      dataset.staff.push(member);
      // `inviteUrl` is a mock-only superset — see handlers-invites.ts's
      // header comment for why a real backend would never return this.
      const token = createInviteToken({
        type: "staff",
        workspaceId: businessId,
        workspaceName: getBusinessName(businessId),
        inviterName: MOCK_AUTH_USER.fullName ?? "The business owner",
        role,
        invitedIdentity: body.email || body.phone || null,
      });
      return HttpResponse.json(
        { id: member.id, status: "pending", invitedAt, inviteUrl: `/invite/${token}` },
        { status: 201 },
      );
    }),

    http.post(`${TENANT_API_BASE}/businesses/:businessId/staff/:id/invite/resend`, async ({ params }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return validationError({ email: "Couldn't resend — no email on file." });
      const dataset = getDataset(String(params.businessId));
      const member = dataset.staff.find((s) => s.id === params.id);
      if (!member) return HttpResponse.json({ statusCode: 404, message: "Staff member not found" }, { status: 404 });
      if (member.status !== "INVITED") {
        return validationError({ status: "This invite was already accepted." });
      }
      if (!member.email) return validationError({ email: "No email on file for this invite." });
      return HttpResponse.json({ message: "Invite resent." });
    }),

    // Real PermissionController routes (PUT /staff/:staffId/permissions &
    // POST /staff/:staffId/permissions/reset-to-role-defaults).
    http.put(`${TENANT_API_BASE}/staff/:staffId/permissions`, async ({ params, request }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return rotatingError("staff-permissions-put");
      const member = findStaffAcrossBusinesses(String(params.staffId));
      if (!member) return HttpResponse.json({ statusCode: 404, message: "Staff member not found" }, { status: 404 });
      if (member.role === "Owner") return conflictError("The owner's access can't be edited.");

      const body = (await request.json().catch(() => ({}))) as {
        permissions?: { resource: string; action: string; granted: boolean }[];
      };
      if (!Array.isArray(body.permissions)) {
        return validationError({ permissions: "A permissions array is required." });
      }
      member.permissions = body.permissions.map((p) => ({
        id: nextMockId("perm"),
        staffId: member.id,
        resource: p.resource,
        action: p.action,
        granted: Boolean(p.granted),
      }));
      return HttpResponse.json(member.permissions);
    }),

    http.post(`${TENANT_API_BASE}/staff/:staffId/permissions/reset-to-role-defaults`, async ({ params }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return rotatingError("staff-permissions-reset");
      const member = findStaffAcrossBusinesses(String(params.staffId));
      if (!member) return HttpResponse.json({ statusCode: 404, message: "Staff member not found" }, { status: 404 });
      if (member.role === "Owner") return conflictError("The owner's access can't be edited.");
      member.permissions = flattenRole(member.id, member.role || "Custom");
      return HttpResponse.json(member.permissions);
    }),
  ];
}
