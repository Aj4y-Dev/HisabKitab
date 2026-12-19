/**
 * Admin Admins (Phase 4) — SUPER_ADMIN-only management of other platform
 * admins. Self-protection guards (can't touch your own role/status,
 * can't demote/deactivate the last active SUPER_ADMIN) are enforced
 * here too, not just hidden in the UI — defense in depth, same
 * principle as Plans' "deactivate blocked while subscribers exist".
 */
import { http, HttpResponse } from "msw";
import type { RequestHandler } from "msw";
import { getScenario } from "./scenario";
import { applySlowScenario, rotatingError, validationError } from "./scenario-responses";
import { loadJSON, debouncedSave, ADMIN_ADMINS_KEY } from "./mock-db";
import { seedAdminAdmins } from "./fixtures/admin-admins";
import { appendAdminAuditLog, getAdminAuditLogSnapshot } from "./handlers-admin-audit";
import { getAdminViewRole } from "./admin-role";
import { MOCK_ADMIN_PROFILE } from "./mock-session";
import { daysFromNowIso } from "./fixtures/nepali";
import { ADMIN_API_BASE } from "./api-base";
import type { AdminAdminRow, AdminAdminDetail, AdminRoleName } from "@/api/admin-types";

const CURRENT_ADMIN_ID = MOCK_ADMIN_PROFILE.id;

const loadedAdmins = loadJSON<AdminAdminDetail[]>(ADMIN_ADMINS_KEY);
const admins: AdminAdminDetail[] = loadedAdmins ?? seedAdminAdmins();
const persistAdmins = debouncedSave(ADMIN_ADMINS_KEY, () => admins);
if (!loadedAdmins) persistAdmins();

function actorEmail(): string {
  return `${getAdminViewRole().toLowerCase().replace("_", "-")}@hisabkitab.app`;
}

function requireReason(body: unknown): string | null {
  const reason = (body as { reason?: string } | null)?.reason?.trim();
  if (!reason || reason.length < 10) return null;
  return reason;
}

function recomputeLastSuperAdmin(): void {
  const activeSuperAdmins = admins.filter((a) => a.roleName === "SUPER_ADMIN" && a.status === "active");
  for (const a of admins) {
    a.isLastSuperAdmin = a.roleName === "SUPER_ADMIN" && a.status === "active" && activeSuperAdmins.length === 1;
  }
}
recomputeLastSuperAdmin();

function toRow(a: AdminAdminDetail): AdminAdminRow {
  return {
    id: a.id,
    email: a.email,
    fullName: a.fullName,
    roleName: a.roleName,
    status: a.status,
    mfaEnabled: a.mfaEnabled,
    lastLoginAt: a.lastLoginAt,
    createdAt: a.createdAt,
    isLastSuperAdmin: a.isLastSuperAdmin,
  };
}

export function adminAdminsHandlers(): RequestHandler[] {
  return [
    http.get(`${ADMIN_API_BASE}/admins`, async ({ request }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return rotatingError("admin-admins-list");

      const url = new URL(request.url);
      const page = Number(url.searchParams.get("page") ?? "1");
      const limit = Number(url.searchParams.get("limit") ?? "25");
      const q = (url.searchParams.get("q") ?? "").toLowerCase().trim();
      const role = url.searchParams.get("role");
      const status = url.searchParams.get("status");

      let rows = admins.map(toRow);
      if (q) rows = rows.filter((r) => r.fullName.toLowerCase().includes(q) || r.email.toLowerCase().includes(q));
      if (role) rows = rows.filter((r) => r.roleName === role);
      if (status) rows = rows.filter((r) => r.status === status);

      const total = rows.length;
      const start = (page - 1) * limit;
      return HttpResponse.json({ data: rows.slice(start, start + limit), meta: { total, page, limit } });
    }),

    http.get(`${ADMIN_API_BASE}/admins/:id`, async ({ params }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return rotatingError("admin-admin-detail");
      const admin = admins.find((a) => a.id === String(params.id));
      if (!admin) return HttpResponse.json({ statusCode: 404, message: "Admin not found." }, { status: 404 });
      const recentAuditActions = getAdminAuditLogSnapshot()
        .filter((r) => r.adminId === admin.id)
        .slice(0, 10)
        .map((r) => ({
          id: r.id,
          adminId: r.adminId,
          adminEmail: r.adminEmail,
          action: r.action,
          targetType: r.targetType,
          targetId: r.targetId,
          outcome: r.outcome,
          statusCode: r.statusCode,
          ipAddress: r.ipAddress,
          createdAt: r.createdAt,
        }));
      return HttpResponse.json({ ...admin, recentAuditActions });
    }),

    http.post(`${ADMIN_API_BASE}/admins/invite`, async ({ request }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return rotatingError("admin-admin-invite");
      const body = (await request.json().catch(() => null)) as { email?: string; role?: AdminRoleName } | null;
      if (!body?.email || !body.role) return validationError({ email: "Email and role are required." });
      if (admins.some((a) => a.email.toLowerCase() === body.email!.toLowerCase())) {
        return validationError({ email: "An admin with this email already exists." });
      }

      const admin: AdminAdminDetail = {
        id: `admin-${Date.now()}`,
        email: body.email,
        fullName: body.email.split("@")[0],
        roleName: body.role,
        status: "pending",
        mfaEnabled: false,
        lastLoginAt: null,
        createdAt: new Date().toISOString(),
        isLastSuperAdmin: false,
        invitedBy: MOCK_ADMIN_PROFILE.fullName,
        invitedAt: new Date().toISOString(),
        inviteExpiresAt: daysFromNowIso(7),
        deactivatedAt: null,
        deactivatedReason: null,
        sessions: [],
        recentAuditActions: [],
      };
      admins.push(admin);
      persistAdmins();
      appendAdminAuditLog({ adminEmail: actorEmail(), action: "admins.invite", targetType: "admin", targetId: admin.id, after: { email: admin.email, roleName: admin.roleName } });
      return HttpResponse.json(admin, { status: 201 });
    }),

    http.post(`${ADMIN_API_BASE}/admins/:id/resend-invite`, async ({ params }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return rotatingError("admin-admin-resend-invite");
      const admin = admins.find((a) => a.id === String(params.id));
      if (!admin) return HttpResponse.json({ statusCode: 404, message: "Admin not found." }, { status: 404 });
      if (admin.status !== "pending") return validationError({ status: "Only a pending invite can be resent." });

      admin.inviteExpiresAt = daysFromNowIso(7);
      persistAdmins();
      appendAdminAuditLog({ adminEmail: actorEmail(), action: "admins.resend_invite", targetType: "admin", targetId: admin.id, after: { inviteExpiresAt: admin.inviteExpiresAt } });
      return HttpResponse.json({ message: `Invite re-sent to ${admin.email}. The previous link no longer works.` });
    }),

    http.post(`${ADMIN_API_BASE}/admins/:id/revoke-invite`, async ({ params, request }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return rotatingError("admin-admin-revoke-invite");
      const index = admins.findIndex((a) => a.id === String(params.id));
      if (index === -1) return HttpResponse.json({ statusCode: 404, message: "Admin not found." }, { status: 404 });
      if (admins[index].status !== "pending") return validationError({ status: "Only a pending invite can be revoked." });
      const reason = requireReason(await request.json().catch(() => null));
      if (!reason) return validationError({ reason: "A reason of at least 10 characters is required." });

      const [removed] = admins.splice(index, 1);
      persistAdmins();
      appendAdminAuditLog({ adminEmail: actorEmail(), action: "admins.revoke_invite", targetType: "admin", targetId: removed.id, reason, before: { email: removed.email, roleName: removed.roleName } });
      return HttpResponse.json({ message: `Invite for ${removed.email} revoked.` });
    }),

    http.post(`${ADMIN_API_BASE}/admins/:id/change-role`, async ({ params, request }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return rotatingError("admin-admin-change-role");
      const admin = admins.find((a) => a.id === String(params.id));
      if (!admin) return HttpResponse.json({ statusCode: 404, message: "Admin not found." }, { status: 404 });
      const body = (await request.json().catch(() => null)) as { reason?: string; roleName?: AdminRoleName } | null;
      const reason = requireReason(body);
      if (!reason) return validationError({ reason: "A reason of at least 10 characters is required." });
      if (!body?.roleName) return validationError({ roleName: "A target role is required." });

      if (admin.id === CURRENT_ADMIN_ID) return validationError({ roleName: "You can't change your own role." });
      if (admin.isLastSuperAdmin && body.roleName !== "SUPER_ADMIN") {
        return validationError({ roleName: "This is the last active Super Admin — promote another admin first." });
      }

      const before = { roleName: admin.roleName };
      admin.roleName = body.roleName;
      recomputeLastSuperAdmin();
      persistAdmins();
      appendAdminAuditLog({ adminEmail: actorEmail(), action: "admins.change_role", targetType: "admin", targetId: admin.id, reason, before, after: { roleName: admin.roleName } });
      return HttpResponse.json(admin);
    }),

    http.post(`${ADMIN_API_BASE}/admins/:id/deactivate`, async ({ params, request }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return rotatingError("admin-admin-deactivate");
      const admin = admins.find((a) => a.id === String(params.id));
      if (!admin) return HttpResponse.json({ statusCode: 404, message: "Admin not found." }, { status: 404 });
      const reason = requireReason(await request.json().catch(() => null));
      if (!reason) return validationError({ reason: "A reason of at least 10 characters is required." });

      if (admin.id === CURRENT_ADMIN_ID) return validationError({ status: "You can't deactivate your own account." });
      if (admin.isLastSuperAdmin) return validationError({ status: "This is the last active Super Admin and can't be deactivated." });

      const before = { status: admin.status };
      admin.status = "deactivated";
      admin.deactivatedAt = new Date().toISOString();
      admin.deactivatedReason = reason;
      admin.sessions = [];
      recomputeLastSuperAdmin();
      persistAdmins();
      appendAdminAuditLog({ adminEmail: actorEmail(), action: "admins.deactivate", targetType: "admin", targetId: admin.id, reason, before, after: { status: "deactivated" } });
      return HttpResponse.json(admin);
    }),

    http.post(`${ADMIN_API_BASE}/admins/:id/reactivate`, async ({ params, request }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return rotatingError("admin-admin-reactivate");
      const admin = admins.find((a) => a.id === String(params.id));
      if (!admin) return HttpResponse.json({ statusCode: 404, message: "Admin not found." }, { status: 404 });
      const reason = requireReason(await request.json().catch(() => null));
      if (!reason) return validationError({ reason: "A reason of at least 10 characters is required." });

      const before = { status: admin.status, mfaEnabled: admin.mfaEnabled };
      admin.status = "active";
      admin.deactivatedAt = null;
      admin.deactivatedReason = null;
      admin.mfaEnabled = false; // re-enrollment required — see docs/admin-overview.md
      recomputeLastSuperAdmin();
      persistAdmins();
      appendAdminAuditLog({ adminEmail: actorEmail(), action: "admins.reactivate", targetType: "admin", targetId: admin.id, reason, before, after: { status: "active", mfaEnabled: false } });
      return HttpResponse.json(admin);
    }),

    http.post(`${ADMIN_API_BASE}/admins/:id/reset-mfa`, async ({ params, request }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return rotatingError("admin-admin-reset-mfa");
      const admin = admins.find((a) => a.id === String(params.id));
      if (!admin) return HttpResponse.json({ statusCode: 404, message: "Admin not found." }, { status: 404 });
      const reason = requireReason(await request.json().catch(() => null));
      if (!reason) return validationError({ reason: "A reason of at least 10 characters is required." });

      const before = { mfaEnabled: admin.mfaEnabled };
      admin.mfaEnabled = false;
      admin.sessions = [];
      persistAdmins();
      appendAdminAuditLog({ adminEmail: actorEmail(), action: "admins.reset_mfa", targetType: "admin", targetId: admin.id, reason, before, after: { mfaEnabled: false } });
      return HttpResponse.json(admin);
    }),

    // My Account — "My sessions" + change-password. Mocking a real backend
    // gap (docs/admin-backend-gaps.md gap #2): the real API has no admin
    // list/revoke-my-own-sessions endpoints yet, so this is a target
    // contract, not a confirmed real shape. Scoped to the current admin's
    // own row in this same roster — one source of truth, no second store.
    http.get(`${ADMIN_API_BASE}/auth/sessions`, async () => {
      await applySlowScenario();
      if (getScenario() === "errors") return rotatingError("admin-auth-sessions-list");
      const self = admins.find((a) => a.id === CURRENT_ADMIN_ID);
      return HttpResponse.json(self?.sessions ?? []);
    }),

    http.delete(`${ADMIN_API_BASE}/auth/sessions/:id`, async ({ params }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return rotatingError("admin-auth-sessions-revoke");
      const self = admins.find((a) => a.id === CURRENT_ADMIN_ID);
      if (!self) return HttpResponse.json({ statusCode: 404, message: "Admin not found." }, { status: 404 });
      const session = self.sessions.find((s) => s.id === String(params.id));
      if (!session) return HttpResponse.json({ statusCode: 404, message: "Session not found." }, { status: 404 });
      if (session.isCurrent) return validationError({ id: "You can't revoke your own current session — log out instead." });

      self.sessions = self.sessions.filter((s) => s.id !== session.id);
      persistAdmins();
      appendAdminAuditLog({ adminEmail: actorEmail(), action: "auth.revoke_session", targetType: "admin", targetId: self.id, before: { sessionId: session.id, device: session.device }, after: null });
      return HttpResponse.json({ message: "Session revoked." });
    }),

    http.post(`${ADMIN_API_BASE}/auth/change-password`, async ({ request }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return rotatingError("admin-auth-change-password");
      const body = (await request.json().catch(() => null)) as { currentPassword?: string; newPassword?: string } | null;
      if (!body?.currentPassword) return validationError({ currentPassword: "Current password is required." });
      if (!body?.newPassword || body.newPassword.length < 12) {
        return validationError({ newPassword: "New password must be at least 12 characters." });
      }
      const self = admins.find((a) => a.id === CURRENT_ADMIN_ID);
      if (self) {
        self.sessions = self.sessions.filter((s) => s.isCurrent);
        persistAdmins();
      }
      appendAdminAuditLog({ adminEmail: actorEmail(), action: "auth.change_password", targetType: "admin", targetId: CURRENT_ADMIN_ID, after: null });
      return HttpResponse.json({ message: "Password changed. Other sessions have been signed out." });
    }),
  ];
}

/** Read-only snapshot for other admin handlers (e.g. the Audit log's "recent actions by this admin" and My Account's own profile) to derive data from the same live admin roster. */
export function getAdminAdminsSnapshot(): AdminAdminDetail[] {
  return admins;
}

/** Used by handlers-admin-auth.ts's /me to keep the mock session's own profile fields (mfaEnabled especially) in sync with what this roster shows for admin-1 after a reset-mfa/reactivate. */
export function getCurrentAdminFromRoster(): AdminAdminDetail | undefined {
  return admins.find((a) => a.id === CURRENT_ADMIN_ID);
}
