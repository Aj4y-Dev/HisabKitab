import { MigrationInterface, QueryRunner } from 'typeorm';

export class AdminTimestampsUseTimestamptz1795939548317 implements MigrationInterface {
  name = 'AdminTimestampsUseTimestamptz1795939548317';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX "public"."IDX_8fde6ae07ca226ba2cbd734b11"`,
    );
    await queryRunner.query(
      `ALTER TABLE "admin_audit_logs" DROP COLUMN "created_at"`,
    );
    await queryRunner.query(
      `ALTER TABLE "admin_audit_logs" ADD "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()`,
    );
    await queryRunner.query(
      `ALTER TABLE "admin_roles" DROP COLUMN "created_at"`,
    );
    await queryRunner.query(
      `ALTER TABLE "admin_roles" ADD "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()`,
    );
    await queryRunner.query(
      `ALTER TABLE "platform_admins" DROP COLUMN "locked_until"`,
    );
    await queryRunner.query(
      `ALTER TABLE "platform_admins" ADD "locked_until" TIMESTAMP WITH TIME ZONE`,
    );
    await queryRunner.query(
      `ALTER TABLE "platform_admins" DROP COLUMN "last_login_at"`,
    );
    await queryRunner.query(
      `ALTER TABLE "platform_admins" ADD "last_login_at" TIMESTAMP WITH TIME ZONE`,
    );
    await queryRunner.query(
      `ALTER TABLE "platform_admins" DROP COLUMN "created_at"`,
    );
    await queryRunner.query(
      `ALTER TABLE "platform_admins" ADD "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()`,
    );
    await queryRunner.query(
      `ALTER TABLE "platform_admins" DROP COLUMN "updated_at"`,
    );
    await queryRunner.query(
      `ALTER TABLE "platform_admins" ADD "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_7e7c2c65c86d7954e001ce3677"`,
    );
    await queryRunner.query(
      `ALTER TABLE "admin_sessions" DROP COLUMN "last_active_at"`,
    );
    // DEFAULT now() added (not in the entity's own type, which has no
    // default) purely so this backfills existing rows instead of
    // failing on the NOT NULL constraint if admin_sessions already
    // has data — app code always sets this explicitly on insert.
    await queryRunner.query(
      `ALTER TABLE "admin_sessions" ADD "last_active_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()`,
    );
    await queryRunner.query(
      `ALTER TABLE "admin_sessions" DROP COLUMN "revoked_at"`,
    );
    await queryRunner.query(
      `ALTER TABLE "admin_sessions" ADD "revoked_at" TIMESTAMP WITH TIME ZONE`,
    );
    await queryRunner.query(
      `ALTER TABLE "admin_sessions" DROP COLUMN "created_at"`,
    );
    await queryRunner.query(
      `ALTER TABLE "admin_sessions" ADD "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_8fde6ae07ca226ba2cbd734b11" ON "admin_audit_logs"  ("admin_id", "created_at") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_7e7c2c65c86d7954e001ce3677" ON "admin_sessions"  ("admin_id", "revoked_at") `,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX "public"."IDX_7e7c2c65c86d7954e001ce3677"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_8fde6ae07ca226ba2cbd734b11"`,
    );
    await queryRunner.query(
      `ALTER TABLE "admin_sessions" DROP COLUMN "created_at"`,
    );
    await queryRunner.query(
      `ALTER TABLE "admin_sessions" ADD "created_at" TIMESTAMP NOT NULL DEFAULT now()`,
    );
    await queryRunner.query(
      `ALTER TABLE "admin_sessions" DROP COLUMN "revoked_at"`,
    );
    await queryRunner.query(
      `ALTER TABLE "admin_sessions" ADD "revoked_at" TIMESTAMP`,
    );
    await queryRunner.query(
      `ALTER TABLE "admin_sessions" DROP COLUMN "last_active_at"`,
    );
    await queryRunner.query(
      `ALTER TABLE "admin_sessions" ADD "last_active_at" TIMESTAMP NOT NULL DEFAULT now()`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_7e7c2c65c86d7954e001ce3677" ON "admin_sessions" USING btree ("admin_id", "revoked_at") `,
    );
    await queryRunner.query(
      `ALTER TABLE "platform_admins" DROP COLUMN "updated_at"`,
    );
    await queryRunner.query(
      `ALTER TABLE "platform_admins" ADD "updated_at" TIMESTAMP NOT NULL DEFAULT now()`,
    );
    await queryRunner.query(
      `ALTER TABLE "platform_admins" DROP COLUMN "created_at"`,
    );
    await queryRunner.query(
      `ALTER TABLE "platform_admins" ADD "created_at" TIMESTAMP NOT NULL DEFAULT now()`,
    );
    await queryRunner.query(
      `ALTER TABLE "platform_admins" DROP COLUMN "last_login_at"`,
    );
    await queryRunner.query(
      `ALTER TABLE "platform_admins" ADD "last_login_at" TIMESTAMP`,
    );
    await queryRunner.query(
      `ALTER TABLE "platform_admins" DROP COLUMN "locked_until"`,
    );
    await queryRunner.query(
      `ALTER TABLE "platform_admins" ADD "locked_until" TIMESTAMP`,
    );
    await queryRunner.query(
      `ALTER TABLE "admin_roles" DROP COLUMN "created_at"`,
    );
    await queryRunner.query(
      `ALTER TABLE "admin_roles" ADD "created_at" TIMESTAMP NOT NULL DEFAULT now()`,
    );
    await queryRunner.query(
      `ALTER TABLE "admin_audit_logs" DROP COLUMN "created_at"`,
    );
    await queryRunner.query(
      `ALTER TABLE "admin_audit_logs" ADD "created_at" TIMESTAMP NOT NULL DEFAULT now()`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_8fde6ae07ca226ba2cbd734b11" ON "admin_audit_logs" USING btree ("admin_id", "created_at") `,
    );
  }
}
