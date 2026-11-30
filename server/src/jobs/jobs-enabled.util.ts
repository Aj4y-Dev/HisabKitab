/**
 * Default true in every real environment; default FALSE under
 * NODE_ENV=test so the e2e suite's app boot doesn't have cron jobs
 * actually firing in the background while tests run — e2e tests call
 * each job's execute() method directly instead (see
 * JobRunnerService.run, which every @Cron handler goes through and
 * which checks this before doing anything). JOBS_ENABLED, if set
 * explicitly, always wins over the NODE_ENV-based default either way.
 */
export function jobsEnabled(): boolean {
  if (process.env.JOBS_ENABLED !== undefined) {
    return process.env.JOBS_ENABLED === 'true';
  }
  return process.env.NODE_ENV !== 'test';
}
