import { MigrationInterface, QueryRunner } from 'typeorm';

export class ReportsIndexes1797384852028 implements MigrationInterface {
  name = 'ReportsIndexes1797384852028';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE INDEX "IDX_c04b1ab3076e753f96c6431828" ON "customers"  ("business_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_100b94c570aef54f53533a44b9" ON "expenses"  ("business_id", "date") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_37213d73214a8c5bb23f196c34" ON "family_incomes"  ("family_id", "date") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_c521bfa700d8bb51d00a36d79e" ON "family_expenses"  ("family_id", "date") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_04ea3c08d98310c4aa4f657ed9" ON "budgets"  ("family_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_f8a1bdc9fdcc2851da9bf0f25b" ON "bills"  ("family_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_1fba89f20c5967a6ddb0fcd527" ON "loans"  ("family_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_dd1b9662799ffc716dcd0214e0" ON "savings_goals"  ("family_id") `,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX "public"."IDX_dd1b9662799ffc716dcd0214e0"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_1fba89f20c5967a6ddb0fcd527"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_f8a1bdc9fdcc2851da9bf0f25b"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_04ea3c08d98310c4aa4f657ed9"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_c521bfa700d8bb51d00a36d79e"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_37213d73214a8c5bb23f196c34"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_100b94c570aef54f53533a44b9"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_c04b1ab3076e753f96c6431828"`,
    );
  }
}
