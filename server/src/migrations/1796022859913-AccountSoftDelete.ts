import { MigrationInterface, QueryRunner } from 'typeorm';

export class AccountSoftDelete1796022859913 implements MigrationInterface {
  name = 'AccountSoftDelete1796022859913';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "users" ADD "deleted_at" TIMESTAMP WITH TIME ZONE`,
    );
    await queryRunner.query(`ALTER TABLE "users" ADD "deleted_reason" text`);
    await queryRunner.query(`ALTER TABLE "users" ADD "deleted_by" uuid`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "deleted_by"`);
    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "deleted_reason"`);
    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "deleted_at"`);
  }
}
