import { Client } from 'pg';

/**
 * Tables that must never be wiped between e2e suites:
 *  - migrations: TypeORM's own tracking table.
 *  - admin_audit_logs: append-only by design (DB trigger blocks UPDATE/
 *    DELETE — see the AdminAuditLogAppendOnly migration). TRUNCATE
 *    bypasses row-level triggers entirely, so this denylist is the only
 *    thing standing between "clean the test DB" and "silently wipe the
 *    one table that's supposed to be impossible to erase." Never remove
 *    this from the list.
 *  - admin_roles / admin_role_permissions: seeded reference data
 *    (pnpm run seed:admin-rbac), not suite-generated — several specs
 *    assume at least one role exists.
 *  - test_run_lock: the cross-process mutex row (see test/utils/
 *    e2e-lock.ts) that's supposed to stay held for the ENTIRE run —
 *    truncating it mid-run would let a second concurrent run slip in
 *    right after the first suite's own afterAll truncation.
 */
const NEVER_TRUNCATE = new Set([
  'migrations',
  'admin_audit_logs',
  'admin_roles',
  'admin_role_permissions',
  'test_run_lock',
]);

/**
 * Truncates every table in the `public` schema except the ones above.
 * Queries pg_tables rather than hardcoding a table list, so a new
 * entity automatically gets cleaned up too without this file needing an
 * update. Single statement (not per-table), RESTART IDENTITY so any
 * serial sequences reset, CASCADE so FK ordering between the truncated
 * tables doesn't matter.
 */
export async function truncateTestData(client: Client): Promise<void> {
  const res = await client.query<{ tablename: string }>(
    `SELECT tablename FROM pg_tables WHERE schemaname = 'public'`,
  );
  const tables = res.rows
    .map((r) => r.tablename)
    .filter((t) => !NEVER_TRUNCATE.has(t));

  if (tables.length === 0) {
    return;
  }

  const quoted = tables.map((t) => `"${t}"`).join(', ');
  await client.query(`TRUNCATE TABLE ${quoted} RESTART IDENTITY CASCADE`);
}

/**
 * Convenience wrapper for a spec file's own afterAll — opens a short-
 * lived connection to whatever DATABASE_URL currently resolves to
 * (DATABASE_URL_TEST under NODE_ENV=test, enforced by test/global-
 * setup.ts), truncates, and closes. Safe to call from every e2e spec
 * file's afterAll for "clean between suites" — redundant with the
 * one-time truncation in global-setup.ts (which only runs once for the
 * whole `jest` invocation), but each file calling it too is what
 * actually delivers "between suites" when several spec files run in
 * the same `pnpm test:e2e` call.
 */
export async function truncateTestDataStandalone(): Promise<void> {
  const url = process.env.DATABASE_URL_TEST;
  if (!url) {
    throw new Error(
      'truncateTestDataStandalone called without DATABASE_URL_TEST set — refusing to guess which DB to truncate.',
    );
  }
  const client = new Client({ connectionString: url });
  await client.connect();
  try {
    await truncateTestData(client);
  } finally {
    await client.end();
  }
}
