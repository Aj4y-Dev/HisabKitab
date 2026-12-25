/**
 * Admin Accounts (Phase 2) — list/detail/actions. Real endpoints
 * confirmed (docs/admin-overview.md); no gaps here — suspend/reactivate/
 * delete/restore all match the tenant-side fields the rest of this app
 * already assumes (suspendedAt/suspendedReason/suspendedBy, etc.).
 */
import { http, HttpResponse } from "msw";
import { ADMIN_API_BASE } from "./api-base";
import type { RequestHandler } from "msw";
import { getScenario } from "./scenario";
import { applySlowScenario, rotatingError, validationError } from "./scenario-responses";
import { loadJSON, debouncedSave, ADMIN_ACCOUNTS_KEY } from "./mock-db";
import { seedAdminAccounts } from "./fixtures/admin-accounts";
import { appendAdminAuditLog } from "./handlers-admin-audit";
import { getAdminViewRole } from "./admin-role";
import { MOCK_ADMIN_PROFILE } from "./mock-session";
import { daysFromNowIso } from "./fixtures/nepali";
import { initAdminBillingStore, getAdminBusinesses, getAdminFamilies, getAdminSubscriptions } from "./admin-billing-store";
import type { AdminAccountDetail, AdminAccountRow } from "@/api/admin-types";

const loadedAccounts = loadJSON<AdminAccountDetail[]>(ADMIN_ACCOUNTS_KEY);
const accounts: AdminAccountDetail[] = loadedAccounts ?? seedAdminAccounts();
const persistAccounts = debouncedSave(ADMIN_ACCOUNTS_KEY, () => accounts);
// A brand-new seed (nothing in localStorage yet) must be flushed
// immediately, not just on the next mutation — otherwise the *next*
// full page navigation (a fresh module evaluation, no mutation having
// happened yet) finds nothing persisted and silently re-randomizes
// everything (names, who has a business/family, non-forced plan
// assignments), breaking any id captured from the page before that
// reload. Re-saving an already-loaded copy is harmless, just redundant.
if (!loadedAccounts) persistAccounts();
// Must run after `accounts` exists, before any admin-billing-store getter
// is used anywhere (including by other handler files) — see that
// module's header comment on why this one-directional init avoids an
// import cycle.
initAdminBillingStore(accounts);

/**
 * Builds the response shape for a single account, replacing the frozen
 * `workspaces`/`subscription`/usage-counts fields with live data from the
 * Workspaces/Subscriptions/Payments stores — see fixtures/admin-billing.ts
 * and admin-billing-store.ts. Every account detail response goes through
 * this rather than returning the stored object directly.
 */
function withLiveBilling(account: AdminAccountDetail): AdminAccountDetail {
  const businesses = getAdminBusinesses().filter((b) => b.ownerAccountId === account.id);
  const families = getAdminFamilies().filter((f) => f.ownerAccountId === account.id);
  const subscription = getAdminSubscriptions().find((s) => s.accountId === account.id) ?? account.subscription;

  const staffUsed = businesses.reduce((sum, b) => sum + b.staffCount, 0);
  const productsUsed = businesses.reduce((sum, b) => sum + b.productCount, 0);

  return {
    ...account,
    workspaces: { businesses, families },
    subscription,
    usage: {
      businesses: { used: businesses.length, limit: account.usage.businesses.limit },
      staff: { used: staffUsed, limit: account.usage.staff.limit },
      products: { used: productsUsed, limit: account.usage.products.limit },
    },
  };
}

function toRow(a: AdminAccountDetail): AdminAccountRow {
  return {
    id: a.id,
    email: a.email,
    phone: a.phone,
    fullName: a.fullName,
    status: a.status,
    planName: a.planName,
    createdAt: a.createdAt,
    lastLoginAt: a.lastLoginAt,
  };
}

/** Read-only snapshot for other admin handlers (e.g. the Dashboard's stats) that need to derive numbers from the same live account data rather than a second, drifting copy. */
export function getAdminAccountsSnapshot(): AdminAccountDetail[] {
  return accounts;
}

function actorEmail(): string {
  return `${getAdminViewRole().toLowerCase().replace("_", "-")}@hisabkitab.app`;
}

function requireReason(body: unknown): string | null {
  const reason = (body as { reason?: string } | null)?.reason?.trim();
  if (!reason || reason.length < 10) return null;
  return reason;
}

export function adminAccountsHandlers(): RequestHandler[] {
  return [
    http.get(`${ADMIN_API_BASE}/accounts`, async ({ request }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return rotatingError("admin-accounts-list");

      const url = new URL(request.url);
      const page = Number(url.searchParams.get("page") ?? "1");
      const limit = Number(url.searchParams.get("limit") ?? "25");
      const q = (url.searchParams.get("q") ?? "").toLowerCase().trim();
      const status = url.searchParams.get("status");
      const planName = url.searchParams.get("planName");
      const sortKey = url.searchParams.get("sort") ?? "createdAt";
      const sortDir = url.searchParams.get("sortDir") === "asc" ? 1 : -1;

      let rows = accounts.map(toRow);
      if (q) rows = rows.filter((r) => r.fullName.toLowerCase().includes(q) || r.email.toLowerCase().includes(q) || (r.phone ?? "").includes(q));
      if (status) rows = rows.filter((r) => r.status === status);
      if (planName) rows = rows.filter((r) => r.planName === planName);

      rows = [...rows].sort((a, b) => {
        const av = a[sortKey as keyof AdminAccountRow] ?? "";
        const bv = b[sortKey as keyof AdminAccountRow] ?? "";
        return av < bv ? -sortDir : av > bv ? sortDir : 0;
      });

      const total = rows.length;
      const start = (page - 1) * limit;
      return HttpResponse.json({ data: rows.slice(start, start + limit), meta: { total, page, limit } });
    }),

    http.get(`${ADMIN_API_BASE}/accounts/:id`, async ({ params }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return rotatingError("admin-account-detail");
      const account = accounts.find((a) => a.id === String(params.id));
      if (!account) return HttpResponse.json({ statusCode: 404, message: "Account not found." }, { status: 404 });
      return HttpResponse.json(withLiveBilling(account));
    }),

    http.post(`${ADMIN_API_BASE}/accounts/:id/suspend`, async ({ params, request }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return rotatingError("admin-account-suspend");
      const account = accounts.find((a) => a.id === String(params.id));
      if (!account) return HttpResponse.json({ statusCode: 404, message: "Account not found." }, { status: 404 });
      const reason = requireReason(await request.json().catch(() => null));
      if (!reason) return validationError({ reason: "A reason of at least 10 characters is required." });

      const before = { status: account.status, suspendedReason: account.suspendedReason };
      account.status = "suspended";
      account.suspendedAt = new Date().toISOString();
      account.suspendedReason = reason;
      account.suspendedBy = MOCK_ADMIN_PROFILE.fullName;
      account.sessions = [];
      persistAccounts();
      appendAdminAuditLog({ adminEmail: actorEmail(), action: "accounts.suspend", targetType: "account", targetId: account.id, reason, before, after: { status: "suspended", suspendedReason: reason } });
      return HttpResponse.json(withLiveBilling(account));
    }),

    http.post(`${ADMIN_API_BASE}/accounts/:id/reactivate`, async ({ params, request }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return rotatingError("admin-account-reactivate");
      const account = accounts.find((a) => a.id === String(params.id));
      if (!account) return HttpResponse.json({ statusCode: 404, message: "Account not found." }, { status: 404 });
      const reason = requireReason(await request.json().catch(() => null));
      if (!reason) return validationError({ reason: "A reason of at least 10 characters is required." });

      const before = { status: account.status, suspendedReason: account.suspendedReason };
      account.status = "active";
      account.suspendedAt = null;
      account.suspendedReason = null;
      account.suspendedBy = null;
      persistAccounts();
      appendAdminAuditLog({ adminEmail: actorEmail(), action: "accounts.reactivate", targetType: "account", targetId: account.id, reason, before, after: { status: "active" } });
      return HttpResponse.json(withLiveBilling(account));
    }),

    http.post(`${ADMIN_API_BASE}/accounts/:id/force-logout`, async ({ params, request }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return rotatingError("admin-account-force-logout");
      const account = accounts.find((a) => a.id === String(params.id));
      if (!account) return HttpResponse.json({ statusCode: 404, message: "Account not found." }, { status: 404 });
      const reason = requireReason(await request.json().catch(() => null));
      if (!reason) return validationError({ reason: "A reason of at least 10 characters is required." });

      account.sessions = [];
      persistAccounts();
      appendAdminAuditLog({ adminEmail: actorEmail(), action: "accounts.force_logout", targetType: "account", targetId: account.id, reason, after: { sessions: [] } });
      return HttpResponse.json({ message: "Every active session for this account was signed out." });
    }),

    http.post(`${ADMIN_API_BASE}/accounts/:id/send-password-reset`, async ({ params }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return rotatingError("admin-account-password-reset");
      const account = accounts.find((a) => a.id === String(params.id));
      if (!account) return HttpResponse.json({ statusCode: 404, message: "Account not found." }, { status: 404 });
      appendAdminAuditLog({ adminEmail: actorEmail(), action: "accounts.send_password_reset", targetType: "account", targetId: account.id });
      return HttpResponse.json({ message: `Password reset email sent to ${account.email}.` });
    }),

    http.post(`${ADMIN_API_BASE}/accounts/:id/resend-verification`, async ({ params }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return rotatingError("admin-account-resend-verification");
      const account = accounts.find((a) => a.id === String(params.id));
      if (!account) return HttpResponse.json({ statusCode: 404, message: "Account not found." }, { status: 404 });
      appendAdminAuditLog({ adminEmail: actorEmail(), action: "accounts.resend_verification", targetType: "account", targetId: account.id });
      return HttpResponse.json({ message: `Verification email re-sent to ${account.email}.` });
    }),

    http.post(`${ADMIN_API_BASE}/accounts/:id/soft-delete`, async ({ params, request }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return rotatingError("admin-account-delete");
      const account = accounts.find((a) => a.id === String(params.id));
      if (!account) return HttpResponse.json({ statusCode: 404, message: "Account not found." }, { status: 404 });
      const reason = requireReason(await request.json().catch(() => null));
      if (!reason) return validationError({ reason: "A reason of at least 10 characters is required." });

      const before = { status: account.status, deletedReason: account.deletedReason };
      account.status = "deleted";
      account.deletedAt = new Date().toISOString();
      account.deletedReason = reason;
      account.deletedBy = MOCK_ADMIN_PROFILE.fullName;
      account.purgeScheduledFor = daysFromNowIso(30);
      account.sessions = [];
      persistAccounts();
      appendAdminAuditLog({ adminEmail: actorEmail(), action: "accounts.delete", targetType: "account", targetId: account.id, reason, before, after: { status: "deleted", purgeScheduledFor: account.purgeScheduledFor } });
      return HttpResponse.json(withLiveBilling(account));
    }),

    http.post(`${ADMIN_API_BASE}/accounts/:id/restore`, async ({ params, request }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return rotatingError("admin-account-restore");
      const account = accounts.find((a) => a.id === String(params.id));
      if (!account) return HttpResponse.json({ statusCode: 404, message: "Account not found." }, { status: 404 });
      const reason = requireReason(await request.json().catch(() => null));
      if (!reason) return validationError({ reason: "A reason of at least 10 characters is required." });

      const before = { status: account.status, deletedReason: account.deletedReason };
      account.status = "active";
      account.deletedAt = null;
      account.deletedReason = null;
      account.deletedBy = null;
      account.purgeScheduledFor = null;
      persistAccounts();
      appendAdminAuditLog({ adminEmail: actorEmail(), action: "accounts.restore", targetType: "account", targetId: account.id, reason, before, after: { status: "active" } });
      return HttpResponse.json(withLiveBilling(account));
    }),
  ];
}
