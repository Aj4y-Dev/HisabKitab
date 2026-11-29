import { MigrationInterface, QueryRunner } from 'typeorm';

export class AdminMfaReplayAndAuditOutcome1795920358246 implements MigrationInterface {
  name = 'AdminMfaReplayAndAuditOutcome1795920358246';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "admin_audit_logs" ADD "outcome" character varying`,
    );
    await queryRunner.query(
      `ALTER TABLE "admin_audit_logs" ADD "status_code" integer`,
    );
    await queryRunner.query(
      `ALTER TABLE "platform_admins" ADD "last_used_totp_step" bigint`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "platform_admins" DROP COLUMN "last_used_totp_step"`,
    );
    await queryRunner.query(
      `ALTER TABLE "admin_audit_logs" DROP COLUMN "status_code"`,
    );
    await queryRunner.query(
      `ALTER TABLE "admin_audit_logs" DROP COLUMN "outcome"`,
    );
  }
}
