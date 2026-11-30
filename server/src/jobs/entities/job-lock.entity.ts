import { Entity, PrimaryColumn, Column } from 'typeorm';

/**
 * A plain row-based lease lock — NOT Postgres advisory locks
 * (pg_try_advisory_lock). Confirmed by hand against this project's
 * actual Neon connection (a pooled "-pooler" endpoint): two separate
 * connections could BOTH acquire the same advisory lock key, because
 * Neon's pooled endpoint runs PgBouncer-style transaction-mode
 * pooling, under which session-level advisory locks are explicitly
 * documented as unreliable — a "session," from Postgres's point of
 * view, doesn't correspond to a stable backend connection across
 * separate statements the way session-level advisory locks require.
 *
 * ownerId is a fresh random id per acquisition — renew/release only
 * ever touch the row if ownerId still matches, so a holder that's
 * running unusually slow (past its own lease) can never renew or
 * release a lock that's since expired and been taken by someone else.
 * lockedUntil is an explicit lease expiry (not "last touched at") —
 * acquiring is a single atomic upsert (`INSERT ... ON CONFLICT
 * (job_name) DO UPDATE ... WHERE job_locks.locked_until < now()`),
 * which Postgres serializes correctly via ordinary row-level locking
 * regardless of what pools the client connections — there's no
 * multi-statement "session" for a pooling layer to lose track of. This
 * also keeps the no-network-call-while-holding-a-lock guarantee
 * trivially true: there is no transaction or connection held open
 * between acquire and release, just independent statements.
 */
@Entity('job_locks')
export class JobLock {
  @PrimaryColumn({ name: 'job_name', type: 'varchar' })
  jobName!: string;

  @Column({ name: 'owner_id', type: 'uuid' })
  ownerId!: string;

  @Column({ name: 'locked_until', type: 'timestamptz' })
  lockedUntil!: Date;
}
