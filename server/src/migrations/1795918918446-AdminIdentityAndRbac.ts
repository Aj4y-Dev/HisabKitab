import { MigrationInterface, QueryRunner } from 'typeorm';

export class AdminIdentityAndRbac1795918918446 implements MigrationInterface {
  name = 'AdminIdentityAndRbac1795918918446';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "admin_audit_logs" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "admin_id" uuid, "action" character varying NOT NULL, "target_type" character varying, "target_id" character varying, "before" jsonb, "after" jsonb, "reason" text, "ip_address" character varying, "user_agent" character varying, "created_at" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_de7a8fc2fbb525484c71a86bb96" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_f258cabf8ecd18d81c64316ff4" ON "admin_audit_logs"  ("target_type", "target_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_8fde6ae07ca226ba2cbd734b11" ON "admin_audit_logs"  ("admin_id", "created_at") `,
    );
    await queryRunner.query(
      `CREATE TABLE "admin_role_permissions" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "role_id" uuid NOT NULL, "resource" character varying NOT NULL, "action" character varying NOT NULL, CONSTRAINT "PK_2a5b7da2fa8a7f90cfa9df390ce" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_c7ffd1ab2159a063e6f64f6af2" ON "admin_role_permissions"  ("role_id", "resource", "action") `,
    );
    await queryRunner.query(
      `CREATE TABLE "admin_roles" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "name" character varying NOT NULL, "description" text, "created_at" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "UQ_6e9e938900168e4a0786bb65889" UNIQUE ("name"), CONSTRAINT "PK_091baca34754e848b9f8c4e7be9" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "platform_admins" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "email" character varying NOT NULL, "password_hash" character varying NOT NULL, "full_name" character varying NOT NULL, "role_id" uuid NOT NULL, "mfa_secret" character varying, "mfa_enabled" boolean NOT NULL DEFAULT false, "failed_login_attempts" integer NOT NULL DEFAULT '0', "locked_until" TIMESTAMP, "is_active" boolean NOT NULL DEFAULT true, "last_login_at" TIMESTAMP, "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_faecb3398d1962507b44c76e4f0" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_7ddfa7abfaf477f671ccc566c8" ON "platform_admins"  ("email") `,
    );
    await queryRunner.query(
      `CREATE TABLE "admin_sessions" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "admin_id" uuid NOT NULL, "hashed_refresh_token" character varying NOT NULL, "ip_address" character varying, "user_agent" character varying, "device" character varying, "last_active_at" TIMESTAMP NOT NULL, "revoked_at" TIMESTAMP, "created_at" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_38bb553c2372215d48de2306c5e" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_7e7c2c65c86d7954e001ce3677" ON "admin_sessions"  ("admin_id", "revoked_at") `,
    );
    await queryRunner.query(
      `ALTER TABLE "admin_role_permissions" ADD CONSTRAINT "FK_1281e7a1dfd40f69468fb5ee3c2" FOREIGN KEY ("role_id") REFERENCES "admin_roles"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "platform_admins" ADD CONSTRAINT "FK_a547e5bc6a044e7eee79d6da7e6" FOREIGN KEY ("role_id") REFERENCES "admin_roles"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "admin_sessions" ADD CONSTRAINT "FK_52683d67b3d122a8867d745beb6" FOREIGN KEY ("admin_id") REFERENCES "platform_admins"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "admin_sessions" DROP CONSTRAINT "FK_52683d67b3d122a8867d745beb6"`,
    );
    await queryRunner.query(
      `ALTER TABLE "platform_admins" DROP CONSTRAINT "FK_a547e5bc6a044e7eee79d6da7e6"`,
    );
    await queryRunner.query(
      `ALTER TABLE "admin_role_permissions" DROP CONSTRAINT "FK_1281e7a1dfd40f69468fb5ee3c2"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_7e7c2c65c86d7954e001ce3677"`,
    );
    await queryRunner.query(`DROP TABLE "admin_sessions"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_7ddfa7abfaf477f671ccc566c8"`,
    );
    await queryRunner.query(`DROP TABLE "platform_admins"`);
    await queryRunner.query(`DROP TABLE "admin_roles"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_c7ffd1ab2159a063e6f64f6af2"`,
    );
    await queryRunner.query(`DROP TABLE "admin_role_permissions"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_8fde6ae07ca226ba2cbd734b11"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_f258cabf8ecd18d81c64316ff4"`,
    );
    await queryRunner.query(`DROP TABLE "admin_audit_logs"`);
  }
}
