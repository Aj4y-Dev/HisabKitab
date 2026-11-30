import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { JobLock } from './entities/job-lock.entity';

// A lease older than this is assumed to belong to a crashed/killed
// process, not a genuinely long-running job — the lock is reclaimable
// past this point rather than stuck forever.
const STALE_LOCK_MS = 60 * 60 * 1000;

/**
 * Row-lease lock keyed by job name — see JobLock's own comment for why
 * this is a plain table row rather than Postgres advisory locks
 * (pg_try_advisory_lock/pg_advisory_unlock don't work reliably through
 * Neon's pooled "-pooler" connection, confirmed by hand against the
 * actual dev/test databases this project uses).
 */
@Injectable()
export class JobLockService {
  constructor(
    @InjectRepository(JobLock)
    private readonly jobLockRepo: Repository<JobLock>,
  ) {}

  /**
   * Runs `fn` only if the lease for `jobName` was acquired. Returns
   * { acquired: false } without calling `fn` otherwise. The lease is
   * always released before this resolves, regardless of how `fn`
   * finishes (success or throw) — released means locked_at is cleared,
   * never that the row is deleted.
   */
  async withLock<T>(
    jobName: string,
    fn: () => Promise<T>,
  ): Promise<{ acquired: boolean; result?: T }> {
    await this.jobLockRepo
      .createQueryBuilder()
      .insert()
      .into(JobLock)
      .values({ jobName, lockedAt: null })
      .orIgnore()
      .execute();

    const staleBefore = new Date(Date.now() - STALE_LOCK_MS);
    const updateResult = await this.jobLockRepo
      .createQueryBuilder()
      .update(JobLock)
      .set({ lockedAt: new Date() })
      .where('job_name = :jobName', { jobName })
      .andWhere('(locked_at IS NULL OR locked_at < :staleBefore)', {
        staleBefore,
      })
      .execute();

    const acquired = (updateResult.affected ?? 0) > 0;
    if (!acquired) {
      return { acquired: false };
    }

    try {
      const result = await fn();
      return { acquired: true, result };
    } finally {
      await this.jobLockRepo
        .createQueryBuilder()
        .update(JobLock)
        .set({ lockedAt: null })
        .where('job_name = :jobName', { jobName })
        .execute();
    }
  }
}
