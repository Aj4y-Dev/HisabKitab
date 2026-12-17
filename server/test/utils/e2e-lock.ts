import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { randomUUID } from 'crypto';
import { Client } from 'pg';

/**
 * Cross-process mutex on the e2e test DB, backed by a lock row rather
 * than a Postgres session-level advisory lock: globalSetup and
 * globalTeardown each run as a one-shot require in Jest's process and
 * do not share in-memory state (Jest explicitly does not support
 * transferring state between them — a held session/connection can't be
 * carried from one to the other), and Neon's pooled connection string
 * means a "hold this connection open for the whole run" session lock
 * isn't reliable anyway. A row with an expiry gives the same "second
 * run fails fast" guarantee while surviving a crashed run (the row
 * just goes stale and a later run reclaims it) rather than wedging
 * forever on a dangling advisory lock.
 */
export const LOCK_KEY = 'e2e-suite';
const LOCK_TTL_MINUTES = 30;

// Only globalSetup and globalTeardown of the SAME `jest` invocation ever
// read/write this path (both run in Jest's single main process, never a
// worker), so a fixed path is enough to hand the holder id from one to
// the other without relying on in-memory module state.
const HOLDER_FILE = path.join(os.tmpdir(), 'hisabkitab-e2e-lock-holder.txt');

async function ensureLockTable(client: Client): Promise<void> {
  await client.query(`
    CREATE TABLE IF NOT EXISTS test_run_lock (
      lock_key text PRIMARY KEY,
      holder text NOT NULL,
      acquired_at timestamptz NOT NULL DEFAULT now(),
      expires_at timestamptz NOT NULL
    )
  `);
}

/**
 * Tries to take the lock. Returns the holder id on success (also
 * persisted to HOLDER_FILE for globalTeardown to pick up), or null if
 * another, still-unexpired run already holds it.
 */
export async function acquireLock(client: Client): Promise<string | null> {
  await ensureLockTable(client);

  const holder = `${randomUUID()}@${os.hostname()}:${process.pid}`;
  const result = await client.query<{ holder: string }>(
    `INSERT INTO test_run_lock (lock_key, holder, expires_at)
     VALUES ($1, $2, now() + ($3 || ' minutes')::interval)
     ON CONFLICT (lock_key) DO UPDATE
       SET holder = EXCLUDED.holder,
           acquired_at = now(),
           expires_at = EXCLUDED.expires_at
       WHERE test_run_lock.expires_at < now()
     RETURNING holder`,
    [LOCK_KEY, holder, String(LOCK_TTL_MINUTES)],
  );

  if (result.rowCount === 0) {
    return null;
  }

  fs.writeFileSync(HOLDER_FILE, holder, 'utf8');
  return holder;
}

/**
 * Releases the lock iff we still hold it (matching holder) — if our
 * row already expired and a later run reclaimed it, this is a no-op
 * rather than deleting someone else's active lock.
 */
export async function releaseLock(client: Client): Promise<void> {
  let holder: string;
  try {
    holder = fs.readFileSync(HOLDER_FILE, 'utf8');
  } catch {
    // No holder file — acquireLock never got far enough to write one
    // (e.g. it was the one that failed fast), nothing to release.
    return;
  }

  await client.query(
    `DELETE FROM test_run_lock WHERE lock_key = $1 AND holder = $2`,
    [LOCK_KEY, holder],
  );

  fs.rmSync(HOLDER_FILE, { force: true });
}
