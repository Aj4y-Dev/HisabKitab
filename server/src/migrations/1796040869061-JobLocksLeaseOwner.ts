import { MigrationInterface, QueryRunner } from 'typeorm';

export class JobLocksLeaseOwner1796040869061 implements MigrationInterface {
  name = 'JobLocksLeaseOwner1796040869061';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // job_locks holds nothing but ephemeral lock-coordination state
    // (no business data) — safe to clear outright rather than try
    // to backfill owner_id/locked_until for rows from the old
    // locked_at-only schema.
    await queryRunner.query(`TRUNCATE TABLE "job_locks"`);
    await queryRunner.query(`ALTER TABLE "job_locks" DROP COLUMN "locked_at"`);
    await queryRunner.query(
      `ALTER TABLE "job_locks" ADD "owner_id" uuid NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "job_locks" ADD "locked_until" TIMESTAMP WITH TIME ZONE NOT NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "job_locks" DROP COLUMN "locked_until"`,
    );
    await queryRunner.query(`ALTER TABLE "job_locks" DROP COLUMN "owner_id"`);
    await queryRunner.query(
      `ALTER TABLE "job_locks" ADD "locked_at" TIMESTAMP WITH TIME ZONE`,
    );
  }
}
