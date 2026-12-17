import { MigrationInterface, QueryRunner } from 'typeorm';

export class AuditLogBeforeAfter1797383946750 implements MigrationInterface {
  name = 'AuditLogBeforeAfter1797383946750';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "audit_logs" ADD "before" jsonb`);
    await queryRunner.query(`ALTER TABLE "audit_logs" ADD "after" jsonb`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "audit_logs" DROP COLUMN "after"`);
    await queryRunner.query(`ALTER TABLE "audit_logs" DROP COLUMN "before"`);
  }
}
