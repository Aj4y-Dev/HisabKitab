/**
 * Admin System (Phase 4) — jobs table, health, and run-now. Real
 * backend reality confirmed in docs/admin-overview.md: 8 named jobs,
 * a real JobRun history entity, GET /system/health computing database
 * status + failed-audit-write count + last *successful* run per job.
 * `run` requires SUPER_ADMIN; `read` is dashboard:read-adjacent but
 * modeled here as its own "system" resource per the seeded matrix.
 */
import { http, HttpResponse } from "msw";
import type { RequestHandler } from "msw";
import { getScenario } from "./scenario";
import { applySlowScenario, rotatingError, validationError } from "./scenario-responses";
import { loadJSON, debouncedSave, ADMIN_SYSTEM_KEY } from "./mock-db";
import { seedAdminJobs, seedAdminJobRuns, seedLastSuccessfulRunByJob, ADMIN_JOB_NAMES } from "./fixtures/admin-system";
import { appendAdminAuditLog } from "./handlers-admin-audit";
import { getAdminViewRole } from "./admin-role";
import { ADMIN_API_BASE } from "./api-base";
import type { AdminJobRow, AdminJobRunRow, AdminSystemHealth } from "@/api/admin-types";

interface SystemStore {
  jobs: AdminJobRow[];
  jobRunsByName: Record<string, AdminJobRunRow[]>;
  lastSuccessfulRunByJob: Record<string, string | null>;
  failedAuditWrites: number;
}

function seedStore(): SystemStore {
  const jobRunsByName: Record<string, AdminJobRunRow[]> = {};
  for (const name of ADMIN_JOB_NAMES) jobRunsByName[name] = seedAdminJobRuns(name);
  return {
    jobs: seedAdminJobs(),
    jobRunsByName,
    lastSuccessfulRunByJob: seedLastSuccessfulRunByJob(),
    failedAuditWrites: 0,
  };
}

const loadedStore = loadJSON<SystemStore>(ADMIN_SYSTEM_KEY);
const store: SystemStore = loadedStore ?? seedStore();
const persistStore = debouncedSave(ADMIN_SYSTEM_KEY, () => store);
if (!loadedStore) persistStore();

function actorEmail(): string {
  return `${getAdminViewRole().toLowerCase().replace("_", "-")}@hisabkitab.app`;
}

function requireReason(body: unknown): string | null {
  const reason = (body as { reason?: string } | null)?.reason?.trim();
  if (!reason || reason.length < 10) return null;
  return reason;
}

export function adminSystemHandlers(): RequestHandler[] {
  return [
    http.get(`${ADMIN_API_BASE}/system/jobs`, async () => {
      await applySlowScenario();
      if (getScenario() === "errors") return rotatingError("admin-system-jobs");
      return HttpResponse.json(store.jobs);
    }),

    http.get(`${ADMIN_API_BASE}/system/health`, async () => {
      await applySlowScenario();
      if (getScenario() === "errors") return rotatingError("admin-system-health");
      const health: AdminSystemHealth = {
        databaseOk: true,
        failedAuditWrites: store.failedAuditWrites,
        lastSuccessfulRunByJob: store.lastSuccessfulRunByJob,
      };
      return HttpResponse.json(health);
    }),

    http.get(`${ADMIN_API_BASE}/system/jobs/:name/runs`, async ({ params, request }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return rotatingError("admin-system-job-runs");
      const name = String(params.name);
      const url = new URL(request.url);
      const page = Number(url.searchParams.get("page") ?? "1");
      const limit = Number(url.searchParams.get("limit") ?? "10");

      const runs = (store.jobRunsByName[name] ?? []).slice().sort((a, b) => b.startedAt.localeCompare(a.startedAt));
      const total = runs.length;
      const start = (page - 1) * limit;
      return HttpResponse.json({ data: runs.slice(start, start + limit), meta: { total, page, limit } });
    }),

    http.post(`${ADMIN_API_BASE}/system/jobs/:name/run`, async ({ params, request }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return rotatingError("admin-system-run-job");
      const name = String(params.name);
      const job = store.jobs.find((j) => j.name === name);
      if (!job) return HttpResponse.json({ statusCode: 404, message: "Job not found." }, { status: 404 });

      const body = (await request.json().catch(() => null)) as { reason?: string; dryRun?: boolean } | null;
      const isDryRun = !!body?.dryRun && job.supportsDryRun;

      if (!isDryRun) {
        const reason = requireReason(body);
        if (!reason) return validationError({ reason: "A reason of at least 10 characters is required to run a job for real." });
      }

      const now = new Date().toISOString();
      const run: AdminJobRunRow = {
        id: `jobrun-${name}-${Date.now()}`,
        jobName: name,
        status: "SUCCESS",
        startedAt: now,
        finishedAt: now,
        rowsAffected: isDryRun ? 3 : Math.floor(Math.random() * 20),
        error: null,
        triggeredBy: "manual",
        dryRun: isDryRun,
        dryRunPreview: isDryRun
          ? [
              { accountId: "acct-6", accountEmail: "preview.one@example.com", businessCount: 1, familyCount: 0 },
              { accountId: "acct-14", accountEmail: "preview.two@example.com", businessCount: 0, familyCount: 1 },
              { accountId: "acct-19", accountEmail: "preview.three@example.com", businessCount: 1, familyCount: 1 },
            ]
          : null,
      };

      store.jobRunsByName[name] = [run, ...(store.jobRunsByName[name] ?? [])];
      job.lastRun = run;
      if (!isDryRun) store.lastSuccessfulRunByJob[name] = now;
      persistStore();

      if (!isDryRun) {
        const reason = (body as { reason: string }).reason;
        appendAdminAuditLog({ adminEmail: actorEmail(), action: "system.run_job", targetType: "job", targetId: name, reason, after: { status: run.status, rowsAffected: run.rowsAffected } });
      }

      return HttpResponse.json(run);
    }),
  ];
}
