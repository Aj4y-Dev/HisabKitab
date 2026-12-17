import { Client } from 'pg';
import { releaseLock } from './utils/e2e-lock';

/**
 * Jest globalTeardown — runs once after every test file finishes,
 * releasing the e2e test-run lock taken in test/global-setup.ts so the
 * next run doesn't have to wait out the lock's expiry. Best-effort: if
 * global setup never got as far as acquiring the lock (e.g. it was the
 * run that failed fast because another run already held it), there's
 * nothing to release and releaseLock() is a no-op.
 */
export default async function globalTeardown(): Promise<void> {
  const testUrl = process.env.DATABASE_URL_TEST;
  if (!testUrl) {
    return;
  }

  const client = new Client({ connectionString: testUrl });
  await client.connect();
  try {
    await releaseLock(client);
    console.log('[e2e global teardown] Lock released.');
  } finally {
    await client.end();
  }
}
