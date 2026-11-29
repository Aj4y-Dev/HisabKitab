/**
 * Shared safety check for every standalone script/CLI tool that touches
 * the database directly (seeds, the legacy-admin migration, the
 * migration CLI via src/data-source.ts). Always prints the target host
 * so it's visible in the terminal before anything runs, and refuses to
 * proceed against a host that isn't on the known-safe allowlist unless
 * explicitly confirmed.
 *
 * The allowlist comes from KNOWN_SAFE_DB_HOSTS (comma-separated
 * hostnames — the dev and test branch hosts), a dedicated env var
 * maintained separately from DATABASE_URL itself. This is deliberate:
 * every caller here connects using DATABASE_URL, so comparing the
 * target against DATABASE_URL's own host would be comparing a variable
 * to itself — always "safe" by construction, including in exactly the
 * case this exists to catch (`DATABASE_URL=<prod-url> pnpm run
 * seed:admin-rbac`, where the override replaces both sides of that
 * comparison at once). KNOWN_SAFE_DB_HOSTS isn't read by anything that
 * picks the connection target, so an override to the connection URL
 * can't silently widen what counts as safe.
 *
 * Override mechanisms (either works) when the host isn't on the list:
 *  - `--confirm` on argv, for the standalone scripts in this directory,
 *    which parse their own argv and don't mind an extra flag.
 *  - `DB_SAFETY_CONFIRM=1` in the environment, for src/data-source.ts,
 *    which is driven by the TypeORM CLI's own (stricter) argv parser —
 *    passing an unrecognized flag through `pnpm run migration:run --
 *    --confirm` risks the CLI itself rejecting it, so an env var is the
 *    reliable option there.
 */
export function resolveHost(url: string | undefined | null): string | null {
  if (!url) {
    return null;
  }
  try {
    return new URL(url).hostname;
  } catch {
    return null;
  }
}

function getAllowlistedHosts(): string[] {
  return (process.env.KNOWN_SAFE_DB_HOSTS ?? '')
    .split(',')
    .map((h) => h.trim())
    .filter(Boolean);
}

export function assertSafeDatabaseTarget(
  targetUrl: string | undefined,
  label: string,
): void {
  const targetHost = resolveHost(targetUrl);

  console.log(
    `[${label}] Target DB host: ${targetHost ?? '(unparseable or missing URL)'}`,
  );

  const allowlist = getAllowlistedHosts();
  const isKnownSafe = targetHost !== null && allowlist.includes(targetHost);

  const confirmed =
    process.argv.includes('--confirm') || process.env.DB_SAFETY_CONFIRM === '1';

  if (isKnownSafe) {
    return;
  }

  if (!confirmed) {
    console.error(
      `[${label}] Refusing to proceed: target host "${targetHost}" is not in ` +
        `KNOWN_SAFE_DB_HOSTS (${allowlist.length ? allowlist.join(', ') : 'unset — nothing is allowlisted'}). ` +
        'Re-run with --confirm (or DB_SAFETY_CONFIRM=1) if this is intentional.',
    );
    process.exit(1);
  }

  console.warn(
    `[${label}] --confirm / DB_SAFETY_CONFIRM=1 set — proceeding against a ` +
      `host not on the allowlist ("${targetHost}"). Make sure this is really what you meant.`,
  );
}
