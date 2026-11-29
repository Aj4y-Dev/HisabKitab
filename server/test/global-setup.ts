// See src/main.ts for why this has to be the very first statement. Jest
// forks test-worker processes after globalSetup finishes, inheriting
// process.env as it stands here — this is what gets TZ=UTC into every
// worker too, not just this global-setup process.
process.env.TZ = 'UTC';

import { execFileSync } from 'child_process';
import { Client } from 'pg';
import { truncateTestData } from './utils/db-cleanup';

/**
 * Jest globalSetup for the e2e suite — runs once, before any test file,
 * in its own process context (no access to app/test module state).
 *
 * Responsibilities, in order:
 *  1. Refuse to continue at all if anything suggests e2e is about to
 *     run against the wrong database (NODE_ENV, DATABASE_URL_TEST
 *     presence, host-vs-dev check).
 *  2. Bring the test branch's schema up to date via the real migration
 *     CLI (migration:run) — never `synchronize`. The test branch was
 *     copied from dev, so it likely already has the schema, but running
 *     this is what makes the suite self-sufficient against a branch
 *     that's behind, freshly recreated, or empty.
 *  3. Truncate every table except the permanently-protected ones (see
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
  const client = new Client({ connectionString: testUrl });
  await client.connect();
  try {
    await truncateTestData(client);
  } finally {
    await client.end();
  }

  console.log('[e2e global setup] Ready.');
}
