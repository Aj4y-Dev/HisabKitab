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
 * A row lease has no such caveat: acquiring is one UPDATE statement
 * (`... WHERE locked_at IS NULL RETURNING ...`), which Postgres
 * serializes correctly via ordinary row-level locking regardless of
 * what pools the client connections — there's no multi-statement
 * "session" for a pooling layer to lose track of. This also keeps the
 * no-network-call-while-holding-a-lock guarantee trivially true: there
 * is no transaction or connection held open between acquire and
 * release, just two independent statements.
 */
@Entity('job_locks')
export class JobLock {
  @PrimaryColumn({ name: 'job_name', type: 'varchar' })
  jobName!: string;

  @Column({ name: 'locked_at', type: 'timestamptz', nullable: true })
  lockedAt!: Date | null;
}
