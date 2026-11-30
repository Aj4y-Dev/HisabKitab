import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { randomUUID } from 'crypto';

interface AcquireResult {
  acquired: boolean;
  ownerId?: string;
}

/**
 * Row-lease lock keyed by job name — see JobLock's own comment for why
 * this is a plain table row rather than Postgres advisory locks.
 */
@Injectable()
export class JobLockService {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  /**
   * One atomic upsert handles both "no row exists yet" and "the
   * existing lease expired" — the ON CONFLICT ... WHERE clause means
   * Postgres only performs (and reports back via RETURNING) the
   * update when the existing lockedUntil is already in the past;
   * otherwise it's a no-op and RETURNING yields nothing, so a single
   * round trip is both the attempt and its own affected-row check —
   * no separate read-then-write race between two concurrent acquirers.
   */
  private async acquire(
    jobName: string,
    leaseMs: number,
  ): Promise<AcquireResult> {
    const ownerId = randomUUID();
    const lockedUntil = new Date(Date.now() + leaseMs);

    const rows = await this.dataSource.query<Array<{ owner_id: string }>>(
      `INSERT INTO job_locks (job_name, owner_id, locked_until)
       VALUES ($1, $2, $3)
       ON CONFLICT (job_name) DO UPDATE
         SET owner_id = EXCLUDED.owner_id, locked_until = EXCLUDED.locked_until
         WHERE job_locks.locked_until < now()
       RETURNING owner_id`,
      [jobName, ownerId, lockedUntil],
    );

    if (rows.length === 1 && rows[0].owner_id === ownerId) {
      return { acquired: true, ownerId };
    }
    return { acquired: false };
  }

  /**
   * Extends the lease — only if `ownerId` still matches the current
   * holder. A job whose own run has outlived its lease (and thus lost
   * the lock to someone else) must never be able to renew or release
   * what it no longer holds.
   */
  private async renewLock(
    jobName: string,
    ownerId: string,
    leaseMs: number,
  ): Promise<boolean> {
    const rows = await this.dataSource.query<Array<{ owner_id: string }>>(
      `UPDATE job_locks SET locked_until = $1
       WHERE job_name = $2 AND owner_id = $3
       RETURNING owner_id`,
      [new Date(Date.now() + leaseMs), jobName, ownerId],
    );
    return rows.length === 1;
  }

  private async release(jobName: string, ownerId: string): Promise<void> {
    await this.dataSource.query(
      `DELETE FROM job_locks WHERE job_name = $1 AND owner_id = $2`,
      [jobName, ownerId],
    );
  }

  /**
   * Runs `fn` only if the lease for `jobName` was acquired. Returns
   * { acquired: false } without calling `fn` otherwise. `fn` is handed
   * a `renew` callback bound to this exact acquisition — a
   * long-running job (reconcile, purge) calls it between batch items
   * to extend the lease past its own worst-case runtime rather than
   * relying on one long initial lease covering everything. The lease
   * is always released before this resolves, regardless of how `fn`
   * finishes (success or throw).
   */
  async withLock<T>(
    jobName: string,
    leaseMs: number,
    fn: (renew: () => Promise<void>) => Promise<T>,
  ): Promise<{ acquired: boolean; result?: T }> {
    const { acquired, ownerId } = await this.acquire(jobName, leaseMs);
    if (!acquired || !ownerId) {
      return { acquired: false };
    }

    const renew = async (): Promise<void> => {
      await this.renewLock(jobName, ownerId, leaseMs);
    };

    try {
      const result = await fn(renew);
      return { acquired: true, result };
    } finally {
      await this.release(jobName, ownerId);
    }
  }
}
