import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Cleanup: the AdminTimestampsUseTimestamptz migration added
 * `DEFAULT now()` to admin_sessions.last_active_at purely so the
 * column-rebuild backfilled any pre-existing rows instead of failing
 * the NOT NULL constraint — the entity itself never declared a
 * default (app code always sets this explicitly). Dropping it now so
 * `migration:generate` shows zero drift against the entity.
 */
export class DropStrayAdminSessionsDefault1795941300000
  implements MigrationInterface
{
  name = 'DropStrayAdminSessionsDefault1795941300000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "admin_sessions" ALTER COLUMN "last_active_at" DROP DEFAULT`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "admin_sessions" ALTER COLUMN "last_active_at" SET DEFAULT now()`,
    );
  }
}
