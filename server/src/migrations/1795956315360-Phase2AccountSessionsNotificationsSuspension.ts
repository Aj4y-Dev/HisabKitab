import { MigrationInterface, QueryRunner } from 'typeorm';

export class Phase2AccountSessionsNotificationsSuspension1795956315360 implements MigrationInterface {
  name = 'Phase2AccountSessionsNotificationsSuspension1795956315360';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "account_sessions" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "user_id" uuid NOT NULL, "hashed_refresh_token" character varying NOT NULL, "ip_address" character varying, "user_agent" character varying, "device" character varying, "last_active_at" TIMESTAMP WITH TIME ZONE NOT NULL, "revoked_at" TIMESTAMP WITH TIME ZONE, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_2cd6ab4022fd3aa1e90ca61e3fb" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_5a9b756ec1cc37c9931510f8bf" ON "account_sessions"  ("user_id", "revoked_at") `,
    );
    await queryRunner.query(
      `CREATE TABLE "notifications" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "recipient_id" uuid NOT NULL, "workspace_type" character varying, "workspace_id" uuid, "event_type" character varying NOT NULL, "title" character varying NOT NULL, "body" text NOT NULL, "channel" character varying NOT NULL DEFAULT 'IN_APP', "read_at" TIMESTAMP WITH TIME ZONE, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_6a72c3c0f683f6462415e653c3a" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_641f0ee71cd18a8bfc646fdf19" ON "notifications"  ("recipient_id", "read_at", "created_at") `,
    );
    await queryRunner.query(
      `ALTER TABLE "businesses" ADD "suspended_at" TIMESTAMP WITH TIME ZONE`,
    );
    await queryRunner.query(
      `ALTER TABLE "businesses" ADD "suspended_reason" text`,
    );
    await queryRunner.query(`ALTER TABLE "businesses" ADD "suspended_by" uuid`);
    await queryRunner.query(
      `ALTER TABLE "families" ADD "status" character varying NOT NULL DEFAULT 'ACTIVE'`,
    );
    await queryRunner.query(
      `ALTER TABLE "families" ADD "suspended_at" TIMESTAMP WITH TIME ZONE`,
    );
    await queryRunner.query(
      `ALTER TABLE "families" ADD "suspended_reason" text`,
    );
    await queryRunner.query(`ALTER TABLE "families" ADD "suspended_by" uuid`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_0bafc77088088e551627162c71"`,
    );
    await queryRunner.query(
      `ALTER TABLE "audit_logs" ALTER COLUMN "workspace_type" DROP NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "audit_logs" ALTER COLUMN "workspace_id" DROP NOT NULL`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_0bafc77088088e551627162c71" ON "audit_logs"  ("workspace_type", "workspace_id", "created_at") `,
    );
    await queryRunner.query(
      `ALTER TABLE "account_sessions" ADD CONSTRAINT "FK_eef77bf8321c2dc5138a3b3d8f2" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "account_sessions" DROP CONSTRAINT "FK_eef77bf8321c2dc5138a3b3d8f2"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_0bafc77088088e551627162c71"`,
    );
    await queryRunner.query(
      `ALTER TABLE "audit_logs" ALTER COLUMN "workspace_id" SET NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "audit_logs" ALTER COLUMN "workspace_type" SET NOT NULL`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_0bafc77088088e551627162c71" ON "audit_logs" USING btree ("created_at", "workspace_id", "workspace_type") `,
    );
    await queryRunner.query(
      `ALTER TABLE "families" DROP COLUMN "suspended_by"`,
    );
    await queryRunner.query(
      `ALTER TABLE "families" DROP COLUMN "suspended_reason"`,
    );
    await queryRunner.query(
      `ALTER TABLE "families" DROP COLUMN "suspended_at"`,
    );
    await queryRunner.query(`ALTER TABLE "families" DROP COLUMN "status"`);
    await queryRunner.query(
      `ALTER TABLE "businesses" DROP COLUMN "suspended_by"`,
    );
    await queryRunner.query(
      `ALTER TABLE "businesses" DROP COLUMN "suspended_reason"`,
    );
    await queryRunner.query(
      `ALTER TABLE "businesses" DROP COLUMN "suspended_at"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_641f0ee71cd18a8bfc646fdf19"`,
    );
    await queryRunner.query(`DROP TABLE "notifications"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_5a9b756ec1cc37c9931510f8bf"`,
    );
    await queryRunner.query(`DROP TABLE "account_sessions"`);
  }
}
