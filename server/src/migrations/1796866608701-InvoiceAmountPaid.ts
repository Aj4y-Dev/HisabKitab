import { MigrationInterface, QueryRunner } from "typeorm";

export class InvoiceAmountPaid1796866608701 implements MigrationInterface {
    name = 'InvoiceAmountPaid1796866608701'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "invoices" ADD "amount_paid" numeric(14,2) NOT NULL DEFAULT '0'`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "invoices" DROP COLUMN "amount_paid"`);
    }

}
