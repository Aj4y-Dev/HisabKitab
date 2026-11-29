// See src/main.ts for why this has to be the very first statement.
process.env.TZ = 'UTC';

import { DataSource, DataSourceOptions } from 'typeorm';
import { assertSafeDatabaseTarget } from '../scripts/lib/db-safety';

// CLI entry point for the `typeorm` migration commands (generate/run/revert)
// — NOT used by the running app (see app.module.ts's TypeOrmModule, which
// stays NestJS-config-driven). Kept as its own DataSource because the CLI
// needs one concrete, importable instance outside Nest's DI container.
try {
  // Node 20.6+/22+ built-in — loads .env into process.env without adding a
  // dotenv dependency. No-op (throws, caught) if the file isn't present,
  // e.g. in CI where real env vars are already injected.
  process.loadEnvFile('.env');
} catch {
  // ignore — fall through to whatever is already in process.env
}

// Migration CLI runs (generate/run/revert) are the highest-stakes script
// in this repo — this is what actually alters schema. Confirm via
// DB_SAFETY_CONFIRM=1 (not --confirm: the TypeORM CLI's own argv parser
// may reject an unrecognized flag) if DATABASE_URL ever points somewhere
// other than the known dev/test host.
assertSafeDatabaseTarget(process.env.DATABASE_URL, 'typeorm-cli');

const scratchSchema = process.env.TYPEORM_SCHEMA || undefined;

const options: DataSourceOptions = {
  type: 'postgres',
  url: process.env.DATABASE_URL,
  // Optional scratch-schema override, used only for one-off baseline
  // generation/verification against an empty target — never set in
  // normal dev/CI use, so it defaults to the real "public" schema.
  //
  // `schema` alone only qualifies DDL that TypeORM itself generates
  // (e.g. migration:generate's CREATE TABLE output); it does NOT set the
  // connection's Postgres search_path, so a migration file's own raw
  // `queryRunner.query(sql)` calls (unqualified identifiers) would still
  // resolve against the server's default search_path ("$user", public)
  // and hit the real public-schema tables. The `extra.options` startup
  // parameter below sets search_path at the actual Postgres connection
  // level, which raw migration SQL does respect.
  schema: scratchSchema,
  // Always force the Postgres session itself to UTC too (on top of
  // every timestamp column now being timestamptz, and process.env.TZ
  // above) — belt-and-suspenders, and keeps raw `psql`/debugging output
  // from ever showing a timezone-shifted value again. Confirmed this
  // specific startup option (unlike search_path) is accepted by Neon's
  // pooler.
  extra: {
    options: scratchSchema
      ? `-c search_path=${scratchSchema} -c timezone=UTC`
      : '-c timezone=UTC',
  },
  entities: [__dirname + '/**/*.entity{.ts,.js}'],
  migrations: [__dirname + '/migrations/*{.ts,.js}'],
  synchronize: false,
};

// The TypeORM CLI requires the module to export exactly one DataSource
// instance — keep this the only export.
export const AppDataSource = new DataSource(options);
