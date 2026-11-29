import { MigrationInterface, QueryRunner } from 'typeorm';

export class UserSuspension1795957802652 implements MigrationInterface {
  name = 'UserSuspension1795957802652';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "users" ADD "suspended_at" TIMESTAMP WITH TIME ZONE`,
    );
    await queryRunner.query(`ALTER TABLE "users" ADD "suspended_reason" text`);
    await queryRunner.query(`ALTER TABLE "users" ADD "suspended_by" uuid`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "suspended_by"`);
    await queryRunner.query(
      `ALTER TABLE "users" DROP COLUMN "suspended_reason"`,
    );
    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "suspended_at"`);
  }
}
