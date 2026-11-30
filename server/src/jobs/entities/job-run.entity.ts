import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
} from 'typeorm';

export enum JobRunStatus {
  RUNNING = 'RUNNING',
  SUCCESS = 'SUCCESS',
  FAILED = 'FAILED',
  // The advisory lock was already held (by a concurrent cron fire, or a
  // manual run overlapping the schedule) — recorded so "last run per
  // job" on the admin dashboard doesn't look like the job silently
  // stopped firing.
  SKIPPED = 'SKIPPED',
}

/**
 * One row per attempt to run a job (scheduled or manual) — see
 * JobRunnerService, the only writer. Never updated after finishedAt is
 * set; a RUNNING row that never got a finishedAt means the process
 * crashed mid-run (visible as such on the admin jobs page).
 */
@Entity('job_runs')
@Index(['jobName', 'startedAt'])
export class JobRun {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'job_name', type: 'varchar' })
  jobName!: string;

  @Column({ type: 'enum', enum: JobRunStatus, default: JobRunStatus.RUNNING })
  status!: JobRunStatus;

  @Column({ name: 'started_at', type: 'timestamptz' })
  startedAt!: Date;

  @Column({ name: 'finished_at', type: 'timestamptz', nullable: true })
  finishedAt!: Date | null;

  @Column({ name: 'rows_affected', type: 'int', nullable: true })
  rowsAffected!: number | null;

  @Column({ type: 'text', nullable: true })
  error!: string | null;

  // Optional structured, job-specific summary — e.g.
  // purgeDeletedAccounts records { purged: [{accountIdHash, counts}],
  // remindersSent } here. Never emails, names, or any other PII —
  // purge records only a one-way hash of the account id (see
  // PurgeDeletedAccountsJob).
  @Column({ type: 'jsonb', nullable: true })
  details!: Record<string, unknown> | null;

  // Distinguishes a cron-triggered run from a manual one (via POST
  // /api/admin/v1/system/jobs/:name/run) — surfaced on the jobs page.
  @Column({ name: 'triggered_by', type: 'varchar', default: 'schedule' })
  triggeredBy!: 'schedule' | 'manual';

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}
