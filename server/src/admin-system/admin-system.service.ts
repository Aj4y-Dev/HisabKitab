import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { JobRun, JobRunStatus } from 'src/jobs/entities/job-run.entity';
import { JobsRegistryService } from 'src/jobs/jobs-registry.service';
import { JobName } from 'src/jobs/job-names';
import { AdminAuditHealthService } from 'src/admin-audit/admin-audit-health.service';

export interface JobSummary {
  jobName: string;
  status: JobRunStatus;
  startedAt: Date;
  finishedAt: Date | null;
  durationMs: number | null;
  rowsAffected: number | null;
  details: Record<string, unknown> | null;
  error: string | null;
  triggeredBy: string;
}

// Raw rows (snake_case columns, see JobRun's @Column names) — distinct
// from the entity shape, which is what runJob's JobRun (from
// JobsRegistryService, via the repository) actually is.
interface RawJobRunRow {
  job_name: string;
  status: JobRunStatus;
  started_at: string;
  finished_at: string | null;
  rows_affected: number | null;
  details: Record<string, unknown> | null;
  error: string | null;
  triggered_by: string;
}

function fromRawRow(row: RawJobRunRow): JobSummary {
  const startedAt = new Date(row.started_at);
  const finishedAt = row.finished_at ? new Date(row.finished_at) : null;
  return {
    jobName: row.job_name,
    status: row.status,
    startedAt,
    finishedAt,
    durationMs: finishedAt ? finishedAt.getTime() - startedAt.getTime() : null,
    rowsAffected: row.rows_affected,
    details: row.details,
    error: row.error,
    triggeredBy: row.triggered_by,
  };
}

function fromEntity(run: JobRun): JobSummary {
  return {
    jobName: run.jobName,
    status: run.status,
    startedAt: run.startedAt,
    finishedAt: run.finishedAt,
    durationMs: run.finishedAt
      ? run.finishedAt.getTime() - run.startedAt.getTime()
      : null,
    rowsAffected: run.rowsAffected,
    details: run.details,
    error: run.error,
    triggeredBy: run.triggeredBy,
  };
}

@Injectable()
export class AdminSystemService {
  constructor(
    @InjectRepository(JobRun)
    private readonly jobRunRepo: Repository<JobRun>,
    @InjectDataSource()
    private readonly dataSource: DataSource,
    private readonly jobsRegistry: JobsRegistryService,
    private readonly auditHealthService: AdminAuditHealthService,
  ) {}

  async listJobs(): Promise<JobSummary[]> {
    const rows = await this.dataSource.query<RawJobRunRow[]>(
      `SELECT DISTINCT ON (job_name) * FROM job_runs ORDER BY job_name, started_at DESC`,
    );
    return rows.map(fromRawRow);
  }

  async getHealth(): Promise<{
    dbOk: boolean;
    failedAuditWrites: number;
    lastSuccessfulRunPerJob: JobSummary[];
  }> {
    let dbOk = true;
    try {
      await this.dataSource.query('SELECT 1');
    } catch {
      dbOk = false;
    }

    const rows = await this.dataSource.query<RawJobRunRow[]>(
      `SELECT DISTINCT ON (job_name) * FROM job_runs WHERE status = $1 ORDER BY job_name, started_at DESC`,
      [JobRunStatus.SUCCESS],
    );

    return {
      dbOk,
      failedAuditWrites: this.auditHealthService.getFailedWriteCount(),
      lastSuccessfulRunPerJob: rows.map(fromRawRow),
    };
  }

  async runJob(name: string, dryRun = false): Promise<JobSummary> {
    if (!Object.values(JobName).includes(name as JobName)) {
      throw new BadRequestException(
        `Unknown job "${name}". Known jobs: ${Object.values(JobName).join(', ')}`,
      );
    }
    const run = await this.jobsRegistry.runByName(
      name as JobName,
      'manual',
      dryRun,
    );
    return fromEntity(run);
  }
}
