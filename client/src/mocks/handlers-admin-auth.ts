/**
 * Admin auth — mirrors the real two-step login flow confirmed in
 * server/src/admin-auth/* (see docs/admin-overview.md): password login
 * returns only a short-lived "pending" token, never a session; a second
 * step (first-time TOTP setup, or verify-mfa for a returning admin)
 * exchanges that for a real access token. There's exactly one mock admin
 * identity — `GET /auth/me` reads its role from the dev "view as role"
 * toolbar (admin-role.ts) fresh on every call, the same way
 * family-role.ts's toggle works for the family workspace, so switching
 * roles + reloading re-shapes every permission check without a real
 * re-login.
 */
import { http, HttpResponse } from "msw";
import { ADMIN_API_BASE } from "./api-base";
import type { RequestHandler } from "msw";
import { getScenario } from "./scenario";
import { applySlowScenario, rotatingError, validationError } from "./scenario-responses";
import { getAdminViewRole } from "./admin-role";
import { effectivePermissions } from "@/features/admin-permissions/matrix";
import { MOCK_ADMIN_PROFILE } from "./mock-session";
import { getCurrentAdminFromRoster } from "./handlers-admin-admins";
import type { AdminLoginResponse, AdminSetupMfaResponse, AdminVerifyMfaResponse, AdminInviteDetails } from "@/api/admin-types";

const PENDING_TOKEN = "mock-admin-pending-token";
const DEMO_TOTP_CODE = "123456";
const LOCKOUT_EMAIL_SENTINEL = "locked@"; // typing an email containing this always simulates an already-locked account
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_MINUTES = 15;

let failedAttempts = 0;
let lockedUntil: number | null = null;
let mfaSecretSet = true; // flip via the "new-admin@" sentinel to exercise first-time setup

function minutesLeft(until: number): number {
  return Math.max(1, Math.ceil((until - Date.now()) / 60_000));
}

export function adminAuthHandlers(): RequestHandler[] {
  return [
    http.post(`${ADMIN_API_BASE}/auth/login`, async ({ request }) => {
      await applySlowScenario();
      const scenario = getScenario();
      if (scenario === "errors") {
        return HttpResponse.json({ statusCode: 401, message: "Invalid email or password." }, { status: 401 });
      }

      const body = (await request.json().catch(() => ({}))) as { email?: string; password?: string };
      const email = (body.email ?? "").toLowerCase();

      if (email.includes(LOCKOUT_EMAIL_SENTINEL) || (lockedUntil && lockedUntil > Date.now())) {
        const until = lockedUntil ?? Date.now() + LOCKOUT_MINUTES * 60_000;
        lockedUntil = until;
        return HttpResponse.json(
          { statusCode: 423, message: `Too many failed attempts. Try again in ${minutesLeft(until)} minute(s).`, code: "ADMIN_LOCKED" },
          { status: 423 },
        );
      }

      if (!email || !body.password) {
        return validationError({ email: "Email and password are required." });
      }
      if (body.password !== "password") {
        failedAttempts += 1;
        if (failedAttempts >= MAX_FAILED_ATTEMPTS) {
          lockedUntil = Date.now() + LOCKOUT_MINUTES * 60_000;
          return HttpResponse.json(
            { statusCode: 423, message: `Too many failed attempts. Try again in ${LOCKOUT_MINUTES} minute(s).`, code: "ADMIN_LOCKED" },
            { status: 423 },
          );
        }
        return HttpResponse.json(
          { statusCode: 401, message: `Incorrect password. ${MAX_FAILED_ATTEMPTS - failedAttempts} attempt(s) left before lockout.` },
          { status: 401 },
        );
      }

      failedAttempts = 0;
      mfaSecretSet = !email.includes("new-admin@");
      const response: AdminLoginResponse = { pendingToken: PENDING_TOKEN, mfaEnabled: mfaSecretSet };
      return HttpResponse.json(response);
    }),

    http.post(`${ADMIN_API_BASE}/auth/setup-mfa`, async ({ request }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return rotatingError("admin-setup-mfa");
      const auth = request.headers.get("authorization");
      if (auth !== `Bearer ${PENDING_TOKEN}`) {
        return HttpResponse.json({ statusCode: 401, message: "Your sign-in session expired. Log in again." }, { status: 401 });
      }
      const response: AdminSetupMfaResponse = {
        secret: "JBSWY3DPEHPK3PXP",
        otpauthUrl: `otpauth://totp/HisabKitab%20Admin:${encodeURIComponent(MOCK_ADMIN_PROFILE.email)}?secret=JBSWY3DPEHPK3PXP&issuer=HisabKitab%20Admin`,
      };
      return HttpResponse.json(response);
    }),

    http.post(`${ADMIN_API_BASE}/auth/verify-mfa`, async ({ request }) => {
      await applySlowScenario();
      if (getScenario() === "errors") {
        return HttpResponse.json({ statusCode: 401, message: "Incorrect verification code." }, { status: 401 });
      }
      const body = (await request.json().catch(() => ({}))) as { pendingToken?: string; code?: string };
      if (body.pendingToken !== PENDING_TOKEN) {
        return HttpResponse.json({ statusCode: 401, message: "Your sign-in session expired. Log in again." }, { status: 401 });
      }
      if (body.code !== DEMO_TOTP_CODE) {
        return HttpResponse.json({ statusCode: 401, message: "Incorrect verification code." }, { status: 401 });
      }
      mfaSecretSet = true;
      const role = getAdminViewRole();
      const response: AdminVerifyMfaResponse = {
        accessToken: `admin-session-${Date.now()}`,
        admin: { ...MOCK_ADMIN_PROFILE, roleName: role, permissions: effectivePermissions(role) },
      };
      return HttpResponse.json(response);
    }),

    http.post(`${ADMIN_API_BASE}/auth/refresh`, async () => {
      await applySlowScenario();
      if (getScenario() === "errors") return HttpResponse.json({ statusCode: 401, message: "Session expired." }, { status: 401 });
      return HttpResponse.json({ accessToken: `admin-session-${Date.now()}` });
    }),

    http.post(`${ADMIN_API_BASE}/auth/logout`, async () => {
      await applySlowScenario();
      return HttpResponse.json({ message: "Logged out successfully." });
    }),

    http.get(`${ADMIN_API_BASE}/auth/me`, async () => {
      await applySlowScenario();
      if (getScenario() === "errors") return rotatingError("admin-me");
      const role = getAdminViewRole();
      // Overlay mfaEnabled/lastLoginAt from the live Admins roster so a
      // reset-mfa or reactivate action taken against this same admin
      // (admin-1) is reflected here too — see handlers-admin-admins.ts.
      const self = getCurrentAdminFromRoster();
      return HttpResponse.json({
        ...MOCK_ADMIN_PROFILE,
        roleName: role,
        mfaEnabled: self?.mfaEnabled ?? MOCK_ADMIN_PROFILE.mfaEnabled,
        permissions: effectivePermissions(role),
      });
    }),

    http.post(`${ADMIN_API_BASE}/auth/change-password`, async ({ request }) => {
      await applySlowScenario();
      if (getScenario() === "errors") {
        return HttpResponse.json({ statusCode: 401, message: "Current password is incorrect." }, { status: 401 });
      }
      const body = (await request.json().catch(() => ({}))) as { currentPassword?: string; newPassword?: string };
      if (!body.currentPassword) return HttpResponse.json({ statusCode: 401, message: "Current password is incorrect." }, { status: 401 });
      if (!body.newPassword || body.newPassword.length < 8) {
        return validationError({ newPassword: "New password must be at least 8 characters." });
      }
      return HttpResponse.json({ message: "Password changed successfully. Every other session was signed out." });
    }),

    // Admin invite accept flow — mirrors the tenant staff/family invite
    // pattern (gap #2's real shape), but a fully separate token space
    // under /admin/invite/:token (never /invite/:token, which is the
    // tenant staff/family route from Phase 8).
    http.get(`${ADMIN_API_BASE}/admins/invite/:token`, async ({ params }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return rotatingError("admin-invite-get");
      const token = String(params.token);
      const demo: Record<string, AdminInviteDetails> = {
        "demo-admin-invite-pending": {
          email: "new-support@hisabkitab.app", roleName: "SUPPORT", invitedBy: "Sita Admin",
          expiresAt: new Date(Date.now() + 20 * 60 * 60 * 1000).toISOString(), state: "pending",
        },
        "demo-admin-invite-expired": {
          email: "late@hisabkitab.app", roleName: "ANALYST", invitedBy: "Sita Admin",
          expiresAt: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(), state: "expired",
        },
        "demo-admin-invite-accepted": {
          email: "already@hisabkitab.app", roleName: "MODERATOR", invitedBy: "Sita Admin",
          expiresAt: new Date(Date.now() + 10 * 60 * 60 * 1000).toISOString(), state: "accepted",
        },
      };
      const invite = demo[token];
      if (!invite) return HttpResponse.json({ statusCode: 404, message: "Invite not found" }, { status: 404 });
      return HttpResponse.json(invite);
    }),

    http.post(`${ADMIN_API_BASE}/admins/accept-invite`, async ({ request }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return validationError({ password: "Password must be at least 8 characters." });
      const body = (await request.json().catch(() => ({}))) as { token?: string; password?: string };
      if (!body.token || !body.password || body.password.length < 8) {
        return validationError({ password: "Password must be at least 8 characters." });
      }
      return HttpResponse.json({ pendingToken: PENDING_TOKEN });
    }),
  ];
}
