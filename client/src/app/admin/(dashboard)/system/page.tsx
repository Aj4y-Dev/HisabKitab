"use client";

import { useState } from "react";
import { AlertTriangle, CheckCircle2, ChevronDown, ChevronUp, Database, Play, ServerCog } from "lucide-react";
import PageHeader from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import StatusBadge from "@/components/ui/status-badge";
import NoViewAccess from "@/components/ui/no-view-access";
import ErrorState from "@/components/ui/error-state";
import CardsSkeleton from "@/components/ui/skeleton-cards";
import Pagination from "@/components/ui/pagination";
import { useToast } from "@/components/ui/toast";
import Timestamp from "@/components/admin/timestamp";
import { useAdminPermissions } from "@/features/admin-permissions/use-admin-permissions";
import { useAdminSystemHealth } from "@/features/admin-dashboard/hooks";
import { useAdminJobsList, useAdminJobRuns, useAdminRunJob } from "@/features/admin-system/hooks";
import { getErrorMessage } from "@/api/errors";
import type { AdminJobRow, AdminJobRunRow, AdminJobRunStatus } from "@/api/admin-types";

const RUN_STATUS_META: Record<AdminJobRunStatus, { label: string; className: string }> = {
  RUNNING: { label: "Running", className: "bg-pale-blue-grey dark:bg-dark-surface-2 text-steel-blue dark:text-sky-accent" },
  SUCCESS: { label: "Success", className: "bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400" },
  FAILED: { label: "Failed", className: "bg-red-50 dark:bg-red-500/15 text-red-600 dark:text-red-400" },
  SKIPPED: { label: "Skipped", className: "bg-marigold-light dark:bg-marigold/20 text-marigold-dark dark:text-marigold" },
};

function durationLabel(startedAt: string, finishedAt: string | null): string {
  if (!finishedAt) return "—";
  const ms = new Date(finishedAt).getTime() - new Date(startedAt).getTime();
  return ms < 1000 ? `${ms}ms` : `${(ms / 1000).toFixed(1)}s`;
}

function isStale(job: AdminJobRow, lastSuccessfulRunByJob: Record<string, string | null>): boolean {
  const lastSuccess = lastSuccessfulRunByJob[job.name];
  if (!lastSuccess) return true;
  const ageMinutes = (Date.now() - new Date(lastSuccess).getTime()) / 60_000;
  return ageMinutes > job.intervalMinutes * 2;
}

export default function AdminSystemPage() {
  const { can } = useAdminPermissions();
  const canView = can("system", "read");
  const canRun = can("system", "run_job");

  const { data: jobs, isLoading, isError, refetch } = useAdminJobsList();
  const { data: health } = useAdminSystemHealth();
  const [runTarget, setRunTarget] = useState<AdminJobRow | null>(null);
  const [historyTarget, setHistoryTarget] = useState<AdminJobRow | null>(null);
  const [expandedError, setExpandedError] = useState<string | null>(null);

  if (!canView) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="System" description="Scheduled jobs and platform health." />
        <NoViewAccess resource="system" />
      </div>
    );
  }

  const lastSuccessfulRunByJob = health?.lastSuccessfulRunByJob ?? {};

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="System" description="Scheduled jobs and platform health." />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Card>
          <CardHeader><CardTitle className="text-xs font-medium text-muted-foreground dark:text-dark-muted">Database</CardTitle></CardHeader>
          <CardContent className="flex items-center gap-2 text-xl font-semibold">
            {health?.databaseOk ? <CheckCircle2 size={20} className="text-emerald-600 dark:text-emerald-400" /> : <AlertTriangle size={20} className="text-red-600 dark:text-red-400" />}
            {health ? (health.databaseOk ? "Healthy" : "Unhealthy") : "—"}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-xs font-medium text-muted-foreground dark:text-dark-muted">Failed audit writes</CardTitle></CardHeader>
          <CardContent className="flex items-center gap-2 text-xl font-semibold">
            <Database size={20} className="text-muted-foreground" />
            {health?.failedAuditWrites ?? "—"}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-xs font-medium text-muted-foreground dark:text-dark-muted">Stale jobs</CardTitle></CardHeader>
          <CardContent className="flex items-center gap-2 text-xl font-semibold">
            <ServerCog size={20} className="text-muted-foreground" />
            {jobs ? jobs.filter((j) => isStale(j, lastSuccessfulRunByJob)).length : "—"}
          </CardContent>
        </Card>
      </div>

      {isLoading ? (
        <CardsSkeleton count={4} />
      ) : isError || !jobs ? (
        <ErrorState onRetry={() => refetch()} />
      ) : (
        <div className="flex flex-col gap-3">
          {jobs.map((job) => {
            const stale = isStale(job, lastSuccessfulRunByJob);
            const run = job.lastRun;
            const runStatusMeta = run ? RUN_STATUS_META[run.status] : null;
            return (
              <Card key={job.name}>
                <CardContent className="flex flex-col gap-3 pt-6">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="font-medium text-charcoal dark:text-dark-text">{job.name}</p>
                      <p className="text-sm text-muted-foreground dark:text-dark-muted">{job.description}</p>
                      <p className="mt-1 text-xs text-muted-foreground dark:text-dark-muted">
                        Schedule: <code>{job.cronExpression}</code> ({job.timezone}) · Next run <Timestamp iso={job.nextRunAt} />
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {stale && (
                        <StatusBadge label="Stale" className="bg-red-50 dark:bg-red-500/15 text-red-600 dark:text-red-400" />
                      )}
                      <Button size="sm" variant="outline" onClick={() => setHistoryTarget(job)}>History</Button>
                      {canRun && (
                        <Button size="sm" variant="outline" onClick={() => setRunTarget(job)}>
                          <Play size={14} />
                          Run now
                        </Button>
                      )}
                    </div>
                  </div>

                  {run && (
                    <div className="flex flex-wrap items-center gap-3 rounded-lg border border-border bg-muted/30 p-3 text-sm dark:border-dark-border">
                      {runStatusMeta && <StatusBadge label={runStatusMeta.label} className={runStatusMeta.className} />}
                      <span className="text-muted-foreground dark:text-dark-muted">Started <Timestamp iso={run.startedAt} /></span>
                      <span className="text-muted-foreground dark:text-dark-muted">Duration {durationLabel(run.startedAt, run.finishedAt)}</span>
                      <span className="text-muted-foreground dark:text-dark-muted">{run.rowsAffected ?? "—"} rows affected</span>
                      <span className="text-muted-foreground dark:text-dark-muted">{run.triggeredBy === "manual" ? "Manually triggered" : "Scheduled"}</span>
                      {run.error && (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="ml-auto text-red-600 dark:text-red-400"
                          onClick={() => setExpandedError(expandedError === `${job.name}-${run.startedAt}` ? null : `${job.name}-${run.startedAt}`)}
                        >
                          Error {expandedError === `${job.name}-${run.startedAt}` ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                        </Button>
                      )}
                      {run.error && expandedError === `${job.name}-${run.startedAt}` && (
                        <p className="w-full rounded-md bg-red-50 p-2 text-xs text-red-600 dark:bg-red-500/10 dark:text-red-400">{run.error}</p>
                      )}
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {runTarget && <RunJobDialog job={runTarget} onClose={() => setRunTarget(null)} />}
      {historyTarget && <JobHistoryDialog job={historyTarget} onClose={() => setHistoryTarget(null)} />}
    </div>
  );
}

function RunJobDialog({ job, onClose }: { job: AdminJobRow; onClose: () => void }) {
  const { toast } = useToast();
  const runJob = useAdminRunJob(job.name);
  const [dryRunResult, setDryRunResult] = useState<AdminJobRunRow | null>(null);
  const [reason, setReason] = useState("");

  async function handleDryRun() {
    try {
      const result = await runJob.mutateAsync({ dryRun: true });
      setDryRunResult(result);
    } catch (err) {
      toast({ title: "Dry run failed", description: getErrorMessage(err, ""), variant: "error" });
    }
  }

  async function handleRunForReal() {
    if (reason.trim().length < 10) return;
    try {
      await runJob.mutateAsync({ reason: reason.trim(), dryRun: false });
      toast({ title: `${job.name} ran successfully.`, variant: "success" });
      onClose();
    } catch (err) {
      toast({ title: "That didn't work", description: getErrorMessage(err, ""), variant: "error" });
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[85vh] overflow-y-auto">
        <DialogHeader><DialogTitle>Run {job.name}</DialogTitle></DialogHeader>
        <div className="flex flex-col gap-4">
          {job.supportsDryRun && !dryRunResult && (
            <div className="rounded-lg border border-border bg-muted/30 p-3 text-sm dark:border-dark-border">
              <p className="mb-2 text-charcoal dark:text-dark-text">This job supports a dry run — preview what it would affect before running for real.</p>
              <Button size="sm" variant="outline" loading={runJob.isPending} onClick={handleDryRun}>Preview (dry run)</Button>
            </div>
          )}

          {dryRunResult && (
            <div className="rounded-lg border border-border bg-muted/30 p-3 text-sm dark:border-dark-border">
              <p className="mb-2 font-medium text-charcoal dark:text-dark-text">Dry run preview — {dryRunResult.rowsAffected ?? 0} account(s) would be affected:</p>
              {dryRunResult.dryRunPreview && dryRunResult.dryRunPreview.length > 0 ? (
                <div className="flex flex-col gap-1.5">
                  {dryRunResult.dryRunPreview.map((p) => (
                    <p key={p.accountId} className="text-xs text-muted-foreground dark:text-dark-muted">
                      {p.accountEmail} — {p.businessCount} business(es), {p.familyCount} famil{p.familyCount === 1 ? "y" : "ies"}
                    </p>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-muted-foreground dark:text-dark-muted">No accounts would be affected right now.</p>
              )}
            </div>
          )}

          <p className="text-sm text-muted-foreground dark:text-dark-muted">Running for real executes {job.name} immediately, outside its normal schedule.</p>

          <div>
            <label htmlFor="run-job-reason" className="mb-1.5 block text-xs font-medium text-muted-foreground">Reason (required, min 10 characters)</label>
            <Textarea id="run-job-reason" value={reason} onChange={(e) => setReason(e.target.value)} rows={3} placeholder="Why are you running this job manually?" />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button disabled={reason.trim().length < 10} loading={runJob.isPending} onClick={handleRunForReal}>
            Run for real
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const RUNS_PAGE_SIZE = 10;

function JobHistoryDialog({ job, onClose }: { job: AdminJobRow; onClose: () => void }) {
  const [page, setPage] = useState(1);
  const { data, isLoading } = useAdminJobRuns(job.name, page, RUNS_PAGE_SIZE);

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader><DialogTitle>Run history — {job.name}</DialogTitle></DialogHeader>
        {isLoading ? (
          <p className="text-sm text-muted-foreground dark:text-dark-muted">Loading…</p>
        ) : !data?.data.length ? (
          <p className="text-sm text-muted-foreground dark:text-dark-muted">No runs recorded yet.</p>
        ) : (
          <div className="flex flex-col gap-2">
            {data.data.map((run) => {
              const meta = RUN_STATUS_META[run.status];
              return (
                <div key={`${job.name}-${run.startedAt}`} className="flex flex-wrap items-center gap-3 border-b border-border pb-2 text-sm last:border-0 dark:border-dark-border">
                  <StatusBadge label={meta.label} className={meta.className} />
                  <Timestamp iso={run.startedAt} className="text-xs text-muted-foreground dark:text-dark-muted" />
                  <span className="text-xs text-muted-foreground dark:text-dark-muted">{durationLabel(run.startedAt, run.finishedAt)}</span>
                  <span className="text-xs text-muted-foreground dark:text-dark-muted">{run.rowsAffected ?? "—"} rows</span>
                  <span className="text-xs text-muted-foreground dark:text-dark-muted">{run.triggeredBy === "manual" ? "Manual" : "Scheduled"}{run.dryRun ? " · dry run" : ""}</span>
                </div>
              );
            })}
          </div>
        )}
        {data && data.meta.total > RUNS_PAGE_SIZE && (
          <Pagination
            currentPage={page}
            totalPages={Math.ceil(data.meta.total / RUNS_PAGE_SIZE)}
            onPageChange={setPage}
          />
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Close</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
