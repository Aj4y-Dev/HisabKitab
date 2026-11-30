import { MigrationInterface, QueryRunner } from 'typeorm';

export class PaymentFixes1796014043740 implements MigrationInterface {
  name = 'PaymentFixes1796014043740';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "subscriptions" ADD "pending_plan_id" uuid`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."subscriptions_pending_billing_cycle_enum" AS ENUM('monthly', 'yearly')`,
    );
    await queryRunner.query(
      `ALTER TABLE "subscriptions" ADD "pending_billing_cycle" "public"."subscriptions_pending_billing_cycle_enum"`,
    );
    await queryRunner.query(
      `ALTER TABLE "payments" ALTER COLUMN "amount" TYPE numeric(12,2)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "payments" ALTER COLUMN "amount" TYPE numeric(10,2)`,
    );
    await queryRunner.query(
      `ALTER TABLE "subscriptions" DROP COLUMN "pending_billing_cycle"`,
    );
    await queryRunner.query(
      `DROP TYPE "public"."subscriptions_pending_billing_cycle_enum"`,
    );
    await queryRunner.query(
      `ALTER TABLE "subscriptions" DROP COLUMN "pending_plan_id"`,
    );
  }
}
