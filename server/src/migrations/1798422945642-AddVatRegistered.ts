import { MigrationInterface, QueryRunner } from "typeorm";

export class AddVatRegistered1798422945642 implements MigrationInterface {
    name = 'AddVatRegistered1798422945642'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "businesses" ADD "vat_registered" boolean NOT NULL DEFAULT false`);
        await queryRunner.query(`ALTER TABLE "family_members" ADD "invite_token_hash" character varying`);
        await queryRunner.query(`ALTER TABLE "family_members" ADD "invite_token_expires" TIMESTAMP WITH TIME ZONE`);
        await queryRunner.query(`ALTER TABLE "audit_logs" ADD "before" jsonb`);
        await queryRunner.query(`ALTER TABLE "audit_logs" ADD "after" jsonb`);
        await queryRunner.query(`ALTER TABLE "family_members" ALTER COLUMN "status" SET DEFAULT 'ACTIVE'`);
        await queryRunner.query(`CREATE INDEX "IDX_c04b1ab3076e753f96c6431828" ON "customers"  ("business_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_100b94c570aef54f53533a44b9" ON "expenses"  ("business_id", "date") `);
        await queryRunner.query(`CREATE INDEX "IDX_37213d73214a8c5bb23f196c34" ON "family_incomes"  ("family_id", "date") `);
        await queryRunner.query(`CREATE INDEX "IDX_c521bfa700d8bb51d00a36d79e" ON "family_expenses"  ("family_id", "date") `);
        await queryRunner.query(`CREATE INDEX "IDX_04ea3c08d98310c4aa4f657ed9" ON "budgets"  ("family_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_f8a1bdc9fdcc2851da9bf0f25b" ON "bills"  ("family_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_1fba89f20c5967a6ddb0fcd527" ON "loans"  ("family_id") `);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_68c33f3d64caafa50fe7672145" ON "family_members"  ("invite_token_hash") `);
        await queryRunner.query(`CREATE INDEX "IDX_dd1b9662799ffc716dcd0214e0" ON "savings_goals"  ("family_id") `);
        await queryRunner.query(`ALTER TABLE "family_members" ADD CONSTRAINT "FK_0bb82eed69c26581e0884653814" FOREIGN KEY ("family_id") REFERENCES "families"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "family_members" DROP CONSTRAINT "FK_0bb82eed69c26581e0884653814"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_dd1b9662799ffc716dcd0214e0"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_68c33f3d64caafa50fe7672145"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_1fba89f20c5967a6ddb0fcd527"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_f8a1bdc9fdcc2851da9bf0f25b"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_04ea3c08d98310c4aa4f657ed9"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_c521bfa700d8bb51d00a36d79e"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_37213d73214a8c5bb23f196c34"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_100b94c570aef54f53533a44b9"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_c04b1ab3076e753f96c6431828"`);
        await queryRunner.query(`ALTER TABLE "family_members" ALTER COLUMN "status" DROP DEFAULT`);
        await queryRunner.query(`ALTER TABLE "audit_logs" DROP COLUMN "after"`);
        await queryRunner.query(`ALTER TABLE "audit_logs" DROP COLUMN "before"`);
        await queryRunner.query(`ALTER TABLE "family_members" DROP COLUMN "invite_token_expires"`);
        await queryRunner.query(`ALTER TABLE "family_members" DROP COLUMN "invite_token_hash"`);
        await queryRunner.query(`ALTER TABLE "businesses" DROP COLUMN "vat_registered"`);
    }

}
