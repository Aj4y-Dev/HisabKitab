import { MigrationInterface, QueryRunner } from 'typeorm';

export class AdminInviteFlow1796048121984 implements MigrationInterface {
  name = 'AdminInviteFlow1796048121984';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "platform_admins" ADD "invite_token_hash" character varying`,
    );
    await queryRunner.query(
      `ALTER TABLE "platform_admins" ADD "invite_token_expires" TIMESTAMP WITH TIME ZONE`,
    );
    await queryRunner.query(
      `ALTER TABLE "platform_admins" ALTER COLUMN "password_hash" DROP NOT NULL`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_93c0672589796eb6ade257973b" ON "platform_admins"  ("invite_token_hash") `,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX "public"."IDX_93c0672589796eb6ade257973b"`,
    );
    await queryRunner.query(
      `ALTER TABLE "platform_admins" ALTER COLUMN "password_hash" SET NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "platform_admins" DROP COLUMN "invite_token_expires"`,
    );
    await queryRunner.query(
      `ALTER TABLE "platform_admins" DROP COLUMN "invite_token_hash"`,
    );
  }
}
