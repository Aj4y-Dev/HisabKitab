import { MigrationInterface, QueryRunner } from "typeorm";

export class BusinessInvoicePrefixAndDefaultTaxRate1796904450791 implements MigrationInterface {
    name = 'BusinessInvoicePrefixAndDefaultTaxRate1796904450791'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "businesses" ADD "invoice_number_prefix" character varying`);
        await queryRunner.query(`ALTER TABLE "businesses" ADD "default_tax_rate" numeric(5,2)`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "businesses" DROP COLUMN "default_tax_rate"`);
        await queryRunner.query(`ALTER TABLE "businesses" DROP COLUMN "invoice_number_prefix"`);
    }

}
