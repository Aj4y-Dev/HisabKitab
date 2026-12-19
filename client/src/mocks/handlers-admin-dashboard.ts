/**
 * Admin Dashboard (Phase 2) — GET /dashboard/stats and GET /system/health.
 * Stats are derived live from the same account seed handlers-admin-
 * accounts.ts mutates, rather than a second static copy, so suspending or
 * deleting an account from the Accounts page is visible here too. System
 * health's job list (Phase 4) isn't built yet — this handler only covers
 * the small health summary the Dashboard widget needs (docs/admin-
 * overview.md's 8 named jobs land with the System page in Phase 4).
 */
import { http, HttpResponse } from "msw";
import { ADMIN_API_BASE } from "./api-base";
import type { RequestHandler } from "msw";
import { getScenario } from "./scenario";
import { applySlowScenario, rotatingError } from "./scenario-responses";
import { getAdminAccountsSnapshot } from "./handlers-admin-accounts";
import { daysAgoIso } from "./fixtures/nepali";
import type { AdminDashboardStats, AdminSystemHealth } from "@/api/admin-types";

const JOB_NAMES = [
  "reconcilePendingPayments",
  "expireSubscriptions",
  "billOverdueSweep",
  "trialEndingReminders",
  "sendPurgeReminders",
  "cleanup",
  "usageSnapshots",
  "purgeDeletedAccounts",
];

function buildStats(): AdminDashboardStats {
  const accounts = getAdminAccountsSnapshot();
  const now = Date.now();
  const thirtyDaysAgo = now - 30 * 24 * 60 * 60 * 1000;

  const signupsLast30Days = accounts.filter((a) => new Date(a.createdAt).getTime() >= thirtyDaysAgo).length;
  const activeAccounts = accounts.filter((a) => a.status === "active");
  const activeAccounts7d = activeAccounts.filter((a) => a.lastLoginAt && Date.now() - new Date(a.lastLoginAt).getTime() <= 7 * 24 * 60 * 60 * 1000).length;
  const activeAccounts30d = activeAccounts.filter((a) => a.lastLoginAt && Date.now() - new Date(a.lastLoginAt).getTime() <= 30 * 24 * 60 * 60 * 1000).length;
  const activeTrials = accounts.filter((a) => a.subscription.status === "trial").length;
  const paidAccounts = accounts.filter((a) => a.planName !== "Free");
  const mrr = paidAccounts.reduce((sum, a) => sum + (a.subscription.billingCycle === "monthly" ? (a.subscription.payments[0]?.amount ?? 0) : (a.subscription.payments[0]?.amount ?? 0) / 12), 0);

  const planCounts = new Map<string, number>();
  for (const a of accounts) planCounts.set(a.planName, (planCounts.get(a.planName) ?? 0) + 1);

  const signupsPerDay = Array.from({ length: 14 }, (_, i) => {
    const dayStart = now - (13 - i) * 24 * 60 * 60 * 1000;
    const dayEnd = dayStart + 24 * 60 * 60 * 1000;
    return {
      date: daysAgoIso(13 - i).slice(0, 10),
      count: accounts.filter((a) => { const t = new Date(a.createdAt).getTime(); return t >= dayStart && t < dayEnd; }).length,
    };
  });

  const revenuePerDay = signupsPerDay.map((d, i) => ({
    date: d.date,
    amount: Math.max(0, Math.round(mrr / 14) + d.count * 500 + Math.round(Math.sin(i * 1.3) * (mrr / 28 || 300))),
  }));

  const recentSignups = [...accounts]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 5)
    .map((a) => ({ id: a.id, email: a.email, fullName: a.fullName, createdAt: a.createdAt }));

  const recentFailedPayments = accounts
    .flatMap((a) => a.subscription.payments.filter((p) => p.status === "failed" || p.status === "expired").map((p) => ({ id: p.id, orderId: p.orderId, accountEmail: a.email, amount: p.amount, gateway: p.gateway, createdAt: p.createdAt })))
    .slice(0, 5);

  return {
    totalAccounts: accounts.length,
    signupsLast30Days,
    activeAccounts7d,
    activeAccounts30d,
    activeTrials,
    trialToPaidConversionPercent: activeTrials > 0 ? Math.round((paidAccounts.length / (paidAccounts.length + activeTrials)) * 100) : 100,
    mrr: Math.round(mrr),
    revenueLast30Days: Math.round(mrr),
    failedOrExpiredPaymentsLast30Days: recentFailedPayments.length,
    signupsPerDay,
    accountsPerPlan: Array.from(planCounts.entries()).map(([planName, count]) => ({ planName, count })),
    revenuePerDay,
    recentSignups,
    recentFailedPayments,
  };
}

function buildHealth(): AdminSystemHealth {
  const lastSuccessfulRunByJob: Record<string, string | null> = {};
  for (const name of JOB_NAMES) lastSuccessfulRunByJob[name] = daysAgoIso(Math.floor(Math.random() * 2));
  return { databaseOk: true, failedAuditWrites: 0, lastSuccessfulRunByJob };
}

export function adminDashboardHandlers(): RequestHandler[] {
  return [
    http.get(`${ADMIN_API_BASE}/dashboard/stats`, async () => {
      await applySlowScenario();
      if (getScenario() === "errors") return rotatingError("admin-dashboard-stats");
      return HttpResponse.json(buildStats());
    }),

    http.get(`${ADMIN_API_BASE}/system/health`, async () => {
      await applySlowScenario();
      if (getScenario() === "errors") return rotatingError("admin-system-health");
      return HttpResponse.json(buildHealth());
    }),
  ];
}
