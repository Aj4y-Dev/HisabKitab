/**
 * Runs `fn` over every item in `items`, at most `concurrency` in flight
 * at once, preserving `items`' order in the returned array. Used by the
 * route-walking guard-coverage suites (tenant-route-guards,
 * admin-route-guards), which call this with `concurrency: 1` against
 * this project's current Neon test branch — measured directly: that
 * pooled endpoint's shared TypeORM connection pool breaks mid-run
 * ("Driver not Connected" cascading into every later query) the moment
 * 2+ requests from this test process are in flight at once, so those
 * two suites stay fully sequential for now and rely on a generous
 * per-test timeout instead. Kept as a real concurrency limiter (not
 * inlined as a for-loop) so raising the limit is a one-line change
 * once a test DB branch that tolerates it is in use.
 */
export async function mapWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  fn: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results: R[] = new Array<R>(items.length);
  let nextIndex = 0;

  async function worker(): Promise<void> {
    for (;;) {
      const index = nextIndex++;
      if (index >= items.length) return;
      results[index] = await fn(items[index], index);
    }
  }

  const workerCount = Math.max(1, Math.min(concurrency, items.length));
  await Promise.all(Array.from({ length: workerCount }, () => worker()));

  return results;
}
