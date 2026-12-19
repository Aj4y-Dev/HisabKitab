/**
 * Admin audit log — a fully separate table from the tenant audit_logs
 * (see docs/admin-overview.md), auto-populated for every mutating admin
 * route. The real backend now sets `before` too (docs/admin-backend-
 * gaps.md gap #3, closed) — a manual snapshot for status-changing
 * mutations, or a generic entity diff for everything else — so every
 * mutating handler that calls `appendAdminAuditLog` is expected to pass
 * a real `before` snapshot (taken immediately before mutating), not
 * leave it null.
 *
 * Seeded with a mix of admin identities/actions beyond what Phase 2
 * alone produces (subscriptions, plans, payments, admins, jobs) so the
 * Audit Log page (Phase 4) and the Accounts/Workspaces/etc. detail
 * Audit tabs both have realistic data to filter/browse from day one,
 * not just whatever this session's own mutations create.
 */
import { http, HttpResponse } from "msw";
import { ADMIN_API_BASE } from "./api-base";
import type { RequestHandler } from "msw";
import { getScenario } from "./scenario";
import { applySlowScenario, rotatingError } from "./scenario-responses";
import { loadJSON, debouncedSave, ADMIN_AUDIT_KEY } from "./mock-db";
import { daysAgoIso } from "./fixtures/nepali";
import type { AdminAuditLogDetail, AdminAuditOutcome } from "@/api/admin-types";

const SEED_ADMINS = [
  { id: "admin-1", email: "sita.admin@hisabkitab.app" },
  { id: "admin-2", email: "hari.support@hisabkitab.app" },
  { id: "admin-3", email: "priya.billing@hisabkitab.app" },
];

function seedAuditLog(): AdminAuditLogDetail[] {
  const entries: { action: string; targetType: string; targetId: string; adminIdx: number; daysAgo: number; outcome: AdminAuditOutcome; statusCode: number }[] = [
    { action: "admins.invite", targetType: "admin", targetId: "admin-4", adminIdx: 0, daysAgo: 29, outcome: "success", statusCode: 201 },
    { action: "subscriptions.extend_trial", targetType: "subscription", targetId: "sub-3", adminIdx: 2, daysAgo: 25, outcome: "success", statusCode: 200 },
    { action: "payments.mark_refunded", targetType: "payment", targetId: "pay-acct-7", adminIdx: 2, daysAgo: 20, outcome: "success", statusCode: 200 },
    { action: "plans.update", targetType: "plan", targetId: "plan-pro", adminIdx: 0, daysAgo: 18, outcome: "success", statusCode: 200 },
    { action: "accounts.force_logout", targetType: "account", targetId: "acct-11", adminIdx: 1, daysAgo: 14, outcome: "success", statusCode: 200 },
    { action: "workspaces.suspend", targetType: "workspace", targetId: "biz-acct-4", adminIdx: 1, daysAgo: 12, outcome: "success", statusCode: 200 },
    { action: "system.run_job", targetType: "job", targetId: "cleanup", adminIdx: 0, daysAgo: 9, outcome: "success", statusCode: 200 },
    { action: "accounts.suspend", targetType: "account", targetId: "acct-3", adminIdx: 1, daysAgo: 3, outcome: "success", statusCode: 200 },
    { action: "accounts.delete", targetType: "account", targetId: "acct-6", adminIdx: 1, daysAgo: 10, outcome: "success", statusCode: 200 },
    { action: "auth.login", targetType: null as unknown as string, targetId: null as unknown as string, adminIdx: 1, daysAgo: 1, outcome: "failure", statusCode: 401 },
  ];

  return entries.map((e, i) => ({
    id: `audit-seed-${i + 1}`,
    adminId: SEED_ADMINS[e.adminIdx].id,
    adminEmail: SEED_ADMINS[e.adminIdx].email,
    action: e.action,
    targetType: e.targetType,
    targetId: e.targetId,
    outcome: e.outcome,
    statusCode: e.statusCode,
    ipAddress: `103.${10 + i}.${20 + i}.${i}`,
    createdAt: daysAgoIso(e.daysAgo),
    reason: e.action.includes("suspend") || e.action.includes("delete") ? "Reason recorded at the time of the action." : null,
    userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
    before: null,
    after: e.outcome === "success" ? { action: e.action } : null,
  }));
}

let auditLog: AdminAuditLogDetail[] = loadJSON<AdminAuditLogDetail[]>(ADMIN_AUDIT_KEY) ?? seedAuditLog();
const persistAuditLog = debouncedSave(ADMIN_AUDIT_KEY, () => auditLog);

/**
 * Called by every mutating admin-* handler so the Audit Log page and the
 * Accounts/Workspaces/etc. detail "Audit" tabs reflect real session
 * activity, not just the static seed above. Pass a `before` snapshot
 * whenever the target entity actually existed pre-mutation (omit only
 * for routes with no natural entity to diff, e.g. a job trigger).
 */
const REDACTED_KEY_PATTERN = /password|secret|token|mfa|otp|refreshtoken/i;

/** Mirrors the real backend's own before/after redaction (docs/admin-backend-gaps.md gap #3) — any key matching this pattern is replaced with "[REDACTED]" rather than stored/returned as-is. */
function redact(snapshot: Record<string, unknown> | null | undefined): Record<string, unknown> | null {
  if (!snapshot) return snapshot ?? null;
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(snapshot)) {
    result[key] = REDACTED_KEY_PATTERN.test(key) ? "[REDACTED]" : value;
  }
  return result;
}

export function appendAdminAuditLog(entry: {
  adminEmail: string;
  action: string;
  targetType: string | null;
  targetId: string | null;
  reason?: string | null;
  before?: Record<string, unknown> | null;
  after?: Record<string, unknown> | null;
  outcome?: AdminAuditOutcome;
  statusCode?: number;
}): void {
  auditLog = [
    {
      id: `audit-${Date.now()}-${Math.round(Math.random() * 1000)}`,
      adminId: "admin-1",
      adminEmail: entry.adminEmail,
      action: entry.action,
      targetType: entry.targetType,
      targetId: entry.targetId,
      outcome: entry.outcome ?? "success",
      statusCode: entry.statusCode ?? 200,
      ipAddress: "127.0.0.1",
      createdAt: new Date().toISOString(),
      reason: entry.reason ?? null,
      userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
      before: redact(entry.before),
      after: redact(entry.after),
    },
    ...auditLog,
  ];
  persistAuditLog();
}

/** Read-only snapshot for other admin handlers (e.g. an Admin's own detail page's "recent audit actions") to derive data from the same live log rather than a second, drifting copy. */
export function getAdminAuditLogSnapshot(): AdminAuditLogDetail[] {
  return auditLog;
}

export function adminAuditLogHandlers(): RequestHandler[] {
  return [
    http.get(`${ADMIN_API_BASE}/audit`, async ({ request }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return rotatingError("admin-audit-list");

      const url = new URL(request.url);
      const page = Number(url.searchParams.get("page") ?? "1");
      const limit = Number(url.searchParams.get("limit") ?? "25");
      const targetType = url.searchParams.get("targetType");
      const targetId = url.searchParams.get("targetId");
      const adminId = url.searchParams.get("adminId");
      const action = url.searchParams.get("action");
      const outcome = url.searchParams.get("outcome");
      const from = url.searchParams.get("from");
      const to = url.searchParams.get("to");

      let rows = [...auditLog].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      if (targetType) rows = rows.filter((r) => r.targetType === targetType);
      if (targetId) rows = rows.filter((r) => r.targetId === targetId);
      if (adminId) rows = rows.filter((r) => r.adminId === adminId);
      if (action) rows = rows.filter((r) => r.action.includes(action));
      if (outcome) rows = rows.filter((r) => r.outcome === outcome);
      if (from) rows = rows.filter((r) => r.createdAt >= from);
      if (to) rows = rows.filter((r) => r.createdAt <= to);

      const total = rows.length;
      const start = (page - 1) * limit;
      const data = rows.slice(start, start + limit).map((r) => ({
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

      return HttpResponse.json({ data, meta: { total, page, limit } });
    }),

    http.get(`${ADMIN_API_BASE}/audit/:id`, async ({ params }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return rotatingError("admin-audit-detail");
      const row = auditLog.find((r) => r.id === String(params.id));
      if (!row) return HttpResponse.json({ statusCode: 404, message: "Audit log entry not found." }, { status: 404 });
      return HttpResponse.json(row);
    }),
  ];
}
