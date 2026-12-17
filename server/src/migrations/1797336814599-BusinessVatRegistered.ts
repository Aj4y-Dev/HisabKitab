import { MigrationInterface, QueryRunner } from "typeorm";

export class BusinessVatRegistered1797336814599 implements MigrationInterface {
    name = 'BusinessVatRegistered1797336814599'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "businesses" ADD "vat_registered" boolean NOT NULL DEFAULT false`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "businesses" DROP COLUMN "vat_registered"`);
    }

}
