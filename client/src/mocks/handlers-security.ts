/**
 * Account-level security surface — Phase 8.
 *
 * `GET /auth/sessions` and `DELETE /auth/sessions/:id` are real
 * (server/src/auth/auth.controller.ts) but not in the generated client
 * (no declared Swagger response type) — mocked here at the real paths.
 * `isCurrent` on each row is this mock's own addition (gap #36): the real
 * endpoint doesn't yet flag which session belongs to the caller's own
 * access token. "Revoke all other sessions" has no dedicated endpoint —
 * the UI just calls DELETE once per non-current row, which the real
 * single-session-revoke endpoint already supports.
 *
 * `GET /auth/security-events` (account-level activity log) has no real
 * endpoint at all (gap #37) — `server/src/audit-logs` only exposes
 * per-business/-family audit logs today, and those rows are nullable-
 * workspace account events (login, password change, etc.), not tied to
 * one. Action values match `AuditAction` exactly (server/src/audit-logs/
 * entities/audit-log.entity.ts): LOGIN, LOGIN_FAILED, LOGIN_NEW_DEVICE,
 * PASSWORD_CHANGE, PASSWORD_RESET, SESSION_REVOKED, EMAIL_CHANGE.
 *
 * `POST /auth/delete-account` has no real endpoint either (gap #38).
 */
import { http, HttpResponse } from "msw";
import { TENANT_API_BASE } from "./api-base";
import type { RequestHandler } from "msw";
import { getScenario } from "./scenario";
import { applySlowScenario, rotatingError, validationError } from "./scenario-responses";
import { loadJSON, debouncedSave, SESSIONS_KEY } from "./mock-db";
import type { AccountSessionRow, SecurityEvent, PaginatedSecurityEvents } from "@/api/manual-types";

function hoursAgoIso(hours: number): string {
  return new Date(Date.now() - hours * 60 * 60 * 1000).toISOString();
}
function daysAgoIso(days: number): string {
  return hoursAgoIso(days * 24);
}

function buildSeededSessions(): AccountSessionRow[] {
  return [
    { id: "sess-1", device: "Chrome on Windows", ipAddress: "103.90.22.14", lastActiveAt: new Date().toISOString(), createdAt: daysAgoIso(30), isCurrent: true },
    { id: "sess-2", device: "Safari on iPhone", ipAddress: "103.90.22.14", lastActiveAt: daysAgoIso(1), createdAt: daysAgoIso(20), isCurrent: false },
    { id: "sess-3", device: "Chrome on Android", ipAddress: "27.34.65.201", lastActiveAt: daysAgoIso(5), createdAt: daysAgoIso(10), isCurrent: false },
  ];
}

const persistedSessions = loadJSON<AccountSessionRow[]>(SESSIONS_KEY);
const sessions: AccountSessionRow[] = persistedSessions ?? buildSeededSessions();
const scheduleSaveSessions = debouncedSave(SESSIONS_KEY, () => sessions);

const securityEvents: SecurityEvent[] = [
  { id: "sec-1", action: "LOGIN", ipAddress: "103.90.22.14", device: "Chrome on Windows", createdAt: hoursAgoIso(1) },
  { id: "sec-2", action: "LOGIN_NEW_DEVICE", ipAddress: "27.34.65.201", device: "Chrome on Android", createdAt: daysAgoIso(10) },
  { id: "sec-3", action: "PASSWORD_CHANGE", ipAddress: "103.90.22.14", device: "Chrome on Windows", createdAt: daysAgoIso(10) },
  { id: "sec-4", action: "LOGIN_FAILED", ipAddress: "185.220.101.7", device: "Unknown device", createdAt: daysAgoIso(15) },
  { id: "sec-5", action: "LOGIN", ipAddress: "103.90.22.14", device: "Safari on iPhone", createdAt: daysAgoIso(20) },
  { id: "sec-6", action: "SESSION_REVOKED", ipAddress: "103.90.22.14", device: "Chrome on Windows", createdAt: daysAgoIso(21) },
  { id: "sec-7", action: "LOGIN", ipAddress: "103.90.22.14", device: "Chrome on Windows", createdAt: daysAgoIso(30) },
];

/** Called from handlers.ts's POST /auth/change-password, mirroring the real `AuthService.changePassword`'s "revoke every other session" behavior. */
export function revokeOtherSessionsForPasswordChange(): void {
  for (let i = sessions.length - 1; i >= 0; i--) {
    if (!sessions[i].isCurrent) sessions.splice(i, 1);
  }
  scheduleSaveSessions();
  securityEvents.unshift({
    id: `sec-${Date.now()}`,
    action: "PASSWORD_CHANGE",
    ipAddress: sessions.find((s) => s.isCurrent)?.ipAddress ?? null,
    device: sessions.find((s) => s.isCurrent)?.device ?? null,
    createdAt: new Date().toISOString(),
  });
}

export function securityHandlers(): RequestHandler[] {
  return [
    http.get(`${TENANT_API_BASE}/auth/sessions`, async () => {
      await applySlowScenario();
      if (getScenario() === "errors") return rotatingError("sessions-list");
      const sorted = [...sessions].sort(
        (a, b) => (b.isCurrent ? 1 : 0) - (a.isCurrent ? 1 : 0) || new Date(b.lastActiveAt).getTime() - new Date(a.lastActiveAt).getTime(),
      );
      return HttpResponse.json(sorted);
    }),

    http.delete(`${TENANT_API_BASE}/auth/sessions/:id`, async ({ params }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return rotatingError("session-revoke");
      const idx = sessions.findIndex((s) => s.id === params.id);
      if (idx === -1) return HttpResponse.json({ statusCode: 404, message: "Session not found" }, { status: 404 });
      if (sessions[idx].isCurrent) {
        return validationError({ id: "You can't revoke your current session this way — use Logout instead." });
      }
      const [revoked] = sessions.splice(idx, 1);
      scheduleSaveSessions();
      securityEvents.unshift({
        id: `sec-${Date.now()}`,
        action: "SESSION_REVOKED",
        ipAddress: revoked.ipAddress,
        device: revoked.device,
        createdAt: new Date().toISOString(),
      });
      return HttpResponse.json({ message: "Session revoked." });
    }),

    http.get(`${TENANT_API_BASE}/auth/security-events`, async ({ request }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return rotatingError("security-events");
      const url = new URL(request.url);
      const page = Math.max(1, Number(url.searchParams.get("page") ?? 1) || 1);
      const limit = Math.max(1, Number(url.searchParams.get("limit") ?? 10) || 10);
      const action = url.searchParams.get("action");

      let items = [...securityEvents].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      if (action) items = items.filter((e) => e.action === action);

      const data = items.slice((page - 1) * limit, (page - 1) * limit + limit);
      const response: PaginatedSecurityEvents = { data, meta: { page, limit, total: items.length } };
      return HttpResponse.json(response);
    }),

    http.post(`${TENANT_API_BASE}/auth/delete-account`, async ({ request }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return validationError({ password: "Current password is incorrect." });
      const body = (await request.json().catch(() => ({}))) as { email?: string; password?: string };
      if (!body.email?.trim() || !body.password?.trim()) {
        return validationError({ password: "Enter your current password to confirm." });
      }
      return HttpResponse.json({
        message: "Your account is scheduled for deletion. Everything will be permanently removed in 30 days unless you contact support before then.",
      });
    }),
  ];
}
