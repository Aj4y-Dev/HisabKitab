// See src/main.ts for why this has to be the very first statement. Jest
// forks test-worker processes after globalSetup finishes, inheriting
// process.env as it stands here — this is what gets TZ=UTC into every
// worker too, not just this global-setup process.
process.env.TZ = 'UTC';

import { execFileSync } from 'child_process';
import { Client } from 'pg';
import { truncateTestData } from './utils/db-cleanup';
import { acquireLock } from './utils/e2e-lock';

/**
 * Jest globalSetup for the e2e suite — runs once, before any test file,
 * in its own process context (no access to app/test module state).
 *
 * Responsibilities, in order:
 *  1. Refuse to continue at all if anything suggests e2e is about to
 *     run against the wrong database (NODE_ENV, DATABASE_URL_TEST
 *     presence, host-vs-dev check).
 *  2. Take the e2e test-run lock (test/utils/e2e-lock.ts) — fails fast,
 *     before touching schema or data, if another run already holds it.
 *     Released in test/global-teardown.ts.
 *  3. Bring the test branch's schema up to date via the real migration
 *     CLI (migration:run) — never `synchronize`. The test branch was
 *     copied from dev, so it likely already has the schema, but running
 *     this is what makes the suite self-sufficient against a branch
 *     that's behind, freshly recreated, or empty.
 *  4. Truncate every table except the permanently-protected ones (see
 *     test/utils/db-cleanup.ts) once, so the suite starts from a known
 *     empty-of-fixtures state regardless of what the branch was copied
 *     with. Each spec file's own afterAll additionally truncates again
 *     — that's what delivers "clean between suites" when multiple spec
 *     files run in one `pnpm test:e2e` invocation (jest-e2e.json pins
 *     maxWorkers to 1 so suites run strictly one at a time against the
 *     shared DB, never racing each other).
 */
export default async function globalSetup(): Promise<void> {
  try {
    process.loadEnvFile('.env');
  } catch {
    // No .env file present — fine if the real env already has the vars
    // (e.g. CI providing them directly).
  }

  if (process.env.NODE_ENV !== 'test') {
    throw new Error(
      `Refusing to run e2e tests: NODE_ENV is "${process.env.NODE_ENV}", expected "test". ` +
        'e2e tests must never run against a non-test environment.',
    );
  }

  const testUrl = process.env.DATABASE_URL_TEST;
  if (!testUrl) {
    throw new Error(
      'DATABASE_URL_TEST is not set. e2e tests must point at a dedicated ' +
        'test database branch — never DATABASE_URL. Set DATABASE_URL_TEST ' +
        'in .env (see .env.example) before running `pnpm test:e2e`.',
    );
  }

  let testHost: string;
  try {
    testHost = new URL(testUrl).hostname;
  } catch {
    throw new Error('DATABASE_URL_TEST is not a valid connection URL.');
  }

  const devUrl = process.env.DATABASE_URL;
  if (devUrl) {
    let devHost: string | undefined;
    try {
      devHost = new URL(devUrl).hostname;
    } catch {
      devHost = undefined;
    }
    if (devHost && devHost === testHost) {
      throw new Error(
        `Refusing to run e2e tests: DATABASE_URL_TEST host (${testHost}) is ` +
          "the same as DATABASE_URL's host. e2e tests must run against a " +
          'separate test branch, not the dev/prod database.',
      );
    }
  }

  console.log(`[e2e global setup] Target test DB host: ${testHost}`);

  const client = new Client({ connectionString: testUrl });
  await client.connect();

  // Acquired first, before migrations/truncation even start — a second
  // concurrent run (another terminal, CI job, etc.) must fail immediately
  // without touching the schema or data at all, not after already having
  // run migrations or wiped tables out from under the run that's really
  // in progress. See test/utils/e2e-lock.ts for why this is a lock row
  // (with expiry) rather than a Postgres advisory lock.
  console.log('[e2e global setup] Acquiring the e2e test-run lock...');
  const holder = await acquireLock(client);
  if (!holder) {
    await client.end();
    throw new Error(
      'Another e2e run is using the test database. Wait for it to finish ' +
        '(or, if it crashed without releasing the lock, it will expire on ' +
        'its own) before starting another.',
    );
  }
  console.log(`[e2e global setup] Lock acquired (holder: ${holder}).`);

  console.log('[e2e global setup] Running migrations against the test DB...');
  execFileSync(
    process.execPath,
    [
      '-r',
      'ts-node/register',
      '-r',
      'tsconfig-paths/register',
      './node_modules/typeorm/cli.js',
      'migration:run',
      '-d',
      'src/data-source.ts',
    ],
    {
      cwd: process.cwd(),
      stdio: 'inherit',
      env: {
        ...process.env,
        // data-source.ts always reads DATABASE_URL — pointing this
        // child process's copy of it at the test URL is what runs the
        // migrations against the test branch instead of dev. Its own
        // assertSafeDatabaseTarget check still runs and will pass
        // silently as long as this host is in KNOWN_SAFE_DB_HOSTS.
        DATABASE_URL: testUrl,
      },
    },
  );

  console.log('[e2e global setup] Truncating test-data tables...');
  try {
    await truncateTestData(client);
  } finally {
    await client.end();
  }

  console.log('[e2e global setup] Ready.');
}
