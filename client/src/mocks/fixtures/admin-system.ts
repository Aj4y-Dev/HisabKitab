/**
 * Seed data for the admin panel's System page (Phase 4) — the 8 real
 * named jobs confirmed in docs/admin-overview.md, each with a run
 * history. `billOverdueSweep` is deliberately seeded with a recent
 * FAILED run *and* a stale last-success (>2x its interval) so the
 * health page's staleness warning has a real case to show.
 */
import { daysAgoIso } from "./nepali";
import type { AdminJobRow, AdminJobRunRow, AdminJobRunStatus } from "@/api/admin-types";

interface JobDef {
  name: string;
  description: string;
  cronExpression: string;
  timezone: "Asia/Kathmandu" | "UTC";
  intervalMinutes: number;
  supportsDryRun: boolean;
}

const JOB_DEFS: JobDef[] = [
  { name: "reconcilePendingPayments", description: "Re-checks pending eSewa/Khalti payments with the gateway and resolves stale ones.", cronExpression: "*/15 * * * *", timezone: "Asia/Kathmandu", intervalMinutes: 15, supportsDryRun: false },
  { name: "expireSubscriptions", description: "Marks subscriptions past their expiry date as expired.", cronExpression: "0 * * * *", timezone: "Asia/Kathmandu", intervalMinutes: 60, supportsDryRun: false },
  { name: "billOverdueSweep", description: "Flags overdue family bills and sends reminder notifications.", cronExpression: "20 0 * * *", timezone: "UTC", intervalMinutes: 1440, supportsDryRun: false },
  { name: "trialEndingReminders", description: "Emails accounts whose trial ends within 3 days.", cronExpression: "0 9 * * *", timezone: "Asia/Kathmandu", intervalMinutes: 1440, supportsDryRun: false },
  { name: "sendPurgeReminders", description: "Reminds soft-deleted accounts of their upcoming permanent purge date.", cronExpression: "5 9 * * *", timezone: "Asia/Kathmandu", intervalMinutes: 1440, supportsDryRun: false },
  { name: "cleanup", description: "Clears expired tokens, stale sessions, and temp uploads.", cronExpression: "0 2 * * *", timezone: "Asia/Kathmandu", intervalMinutes: 1440, supportsDryRun: false },
  { name: "usageSnapshots", description: "Records a daily usage snapshot (businesses, staff, products) per account for plan-limit tracking.", cronExpression: "15 2 * * *", timezone: "Asia/Kathmandu", intervalMinutes: 1440, supportsDryRun: false },
  { name: "purgeDeletedAccounts", description: "Permanently purges accounts whose 30-day post-deletion grace period has elapsed.", cronExpression: "30 2 * * *", timezone: "Asia/Kathmandu", intervalMinutes: 1440, supportsDryRun: true },
];

function nextRunFromCron(intervalMinutes: number): string {
  // Simplified: next run = now + one interval, good enough for a mock.
  return new Date(Date.now() + intervalMinutes * 60_000).toISOString();
}

function buildRuns(job: JobDef, count: number): AdminJobRunRow[] {
  const runs: AdminJobRunRow[] = [];
  for (let i = 0; i < count; i++) {
    const isStaleDemo = job.name === "billOverdueSweep";
    const status: AdminJobRunStatus = isStaleDemo && i === 0 ? "FAILED" : i === count - 1 ? "SKIPPED" : "SUCCESS";
    const startedAt = isStaleDemo ? daysAgoIso(3 + i * 1) : daysAgoIso(i * (job.intervalMinutes / 1440 || 0.05));
    const durationMs = 500 + Math.floor(Math.random() * 4000);
    runs.push({
      id: `jobrun-${job.name}-${i + 1}`,
      jobName: job.name,
      status,
      startedAt,
      finishedAt: new Date(new Date(startedAt).getTime() + durationMs).toISOString(),
      rowsAffected: status === "SUCCESS" ? Math.floor(Math.random() * 50) : status === "FAILED" ? null : 0,
      error: status === "FAILED" ? "Gateway request timed out after 30s." : null,
      triggeredBy: i === 0 && Math.random() < 0.15 ? "manual" : "schedule",
      dryRun: false,
      dryRunPreview: null,
    });
  }
  return runs;
}

export function seedAdminJobs(): AdminJobRow[] {
  return JOB_DEFS.map((job) => {
    const runs = buildRuns(job, 1);
    return {
      name: job.name,
      description: job.description,
      cronExpression: job.cronExpression,
      timezone: job.timezone,
      intervalMinutes: job.intervalMinutes,
      lastRun: runs[0] ?? null,
      nextRunAt: nextRunFromCron(job.intervalMinutes),
      supportsDryRun: job.supportsDryRun,
    };
  });
}

export function seedAdminJobRuns(jobName: string): AdminJobRunRow[] {
  const job = JOB_DEFS.find((j) => j.name === jobName);
  if (!job) return [];
  const runs = buildRuns(job, 12);
  if (job.name === "purgeDeletedAccounts") {
    runs[2] = {
      ...runs[2],
      dryRun: true,
      rowsAffected: 3,
      dryRunPreview: [
        { accountId: "acct-6", accountEmail: "preview.one@example.com", businessCount: 1, familyCount: 0 },
        { accountId: "acct-14", accountEmail: "preview.two@example.com", businessCount: 0, familyCount: 1 },
        { accountId: "acct-19", accountEmail: "preview.three@example.com", businessCount: 1, familyCount: 1 },
      ],
    };
  }
  return runs;
}

export function seedLastSuccessfulRunByJob(): Record<string, string | null> {
  const result: Record<string, string | null> = {};
  for (const job of JOB_DEFS) {
    result[job.name] = job.name === "billOverdueSweep" ? daysAgoIso(4) : daysAgoIso(0);
  }
  return result;
}

export const ADMIN_JOB_NAMES = JOB_DEFS.map((j) => j.name);
