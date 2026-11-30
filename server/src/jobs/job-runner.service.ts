import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { JobRun, JobRunStatus } from './entities/job-run.entity';
import { JobLockService } from './job-lock.service';
import { JobName } from './job-names';
import { getJobLeaseMs } from './job-lease.config';

export interface JobOutcome {
  rowsAffected?: number | null;
  details?: Record<string, unknown> | null;
}

/**
 * The only way any job actually runs — both the @Cron handlers in
 * SchedulerService and the manual POST /system/jobs/:name/run endpoint
 * call this, never the job's execute() directly. Guarantees, in order:
 *  1. Takes the job's lease lock first (see JobLockService) — a
 *     second concurrent attempt (overlapping schedule, or a manual run
 *     racing the cron) is skipped, recorded as SKIPPED, never run.
 *  2. Records a job_runs row with start, end, status, rows affected,
 *     optional structured details, and any error — for every outcome,
 *     including a failure.
 *  3. Never throws — a job's own exception is caught, recorded as
 *     FAILED, and swallowed. Nothing here can ever take down the
 *     scheduler or the calling admin endpoint.
 */
@Injectable()
export class JobRunnerService {
  private readonly logger = new Logger(JobRunnerService.name);

  constructor(
    @InjectRepository(JobRun)
    private readonly jobRunRepo: Repository<JobRun>,
    private readonly jobLockService: JobLockService,
  ) {}

  async run(
    jobName: JobName,
    fn: (renew: () => Promise<void>) => Promise<number | void | JobOutcome>,
    triggeredBy: 'schedule' | 'manual' = 'schedule',
  ): Promise<JobRun> {
    try {
      const startedAt = new Date();
      const leaseMs = getJobLeaseMs(jobName);
      const { acquired, result } = await this.jobLockService.withLock(
        jobName,
        leaseMs,
        async (renew) => {
          try {
            const raw = await fn(renew);
            const outcome: JobOutcome =
              raw && typeof raw === 'object'
                ? raw
                : { rowsAffected: typeof raw === 'number' ? raw : null };
            return {
              status: JobRunStatus.SUCCESS,
              rowsAffected: outcome.rowsAffected ?? null,
              details: outcome.details ?? null,
              error: null as string | null,
            };
          } catch (err) {
            const message = err instanceof Error ? err.message : String(err);
            this.logger.error(
              `Job "${jobName}" failed: ${message}`,
              err instanceof Error ? err.stack : undefined,
            );
            return {
              status: JobRunStatus.FAILED,
              rowsAffected: null,
              details: null,
              error: message,
            };
          }
        },
      );

      const finishedAt = new Date();

      if (!acquired) {
        return this.jobRunRepo.save(
          this.jobRunRepo.create({
            jobName,
            status: JobRunStatus.SKIPPED,
            startedAt,
            finishedAt,
            rowsAffected: null,
            details: null,
            error: 'Job lease already held by another run',
            triggeredBy,
          }),
        );
      }

      return this.jobRunRepo.save(
        this.jobRunRepo.create({
          jobName,
          status: result!.status,
          startedAt,
          finishedAt,
          rowsAffected: result!.rowsAffected,
          details: result!.details,
          error: result!.error,
          triggeredBy,
        }),
      );
    } catch (err) {
      // The runner's own bookkeeping (lock acquisition, DB write)
      // failed — still must never throw out of a @Cron handler. Best
      // effort to record it; if even that fails, just log.
      const message = err instanceof Error ? err.message : String(err);
      this.logger.error(
        `JobRunnerService itself failed for "${jobName}": ${message}`,
      );
      try {
        return await this.jobRunRepo.save(
          this.jobRunRepo.create({
            jobName,
            status: JobRunStatus.FAILED,
            startedAt: new Date(),
            finishedAt: new Date(),
            rowsAffected: null,
            details: null,
            error: `job runner error: ${message}`,
            triggeredBy,
          }),
        );
      } catch {
        return this.jobRunRepo.create({
          jobName,
          status: JobRunStatus.FAILED,
          startedAt: new Date(),
          finishedAt: new Date(),
          rowsAffected: null,
          details: null,
          error: message,
          triggeredBy,
        });
      }
    }
  }
}
