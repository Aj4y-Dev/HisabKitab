import { MigrationInterface, QueryRunner } from "typeorm";

export class StaffInviteToken1796904771110 implements MigrationInterface {
    name = 'StaffInviteToken1796904771110'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "staff" ADD "invite_token_hash" character varying`);
        await queryRunner.query(`ALTER TABLE "staff" ADD "invite_token_expires" TIMESTAMP WITH TIME ZONE`);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_f2f9e96849494dd2a747dc7f44" ON "staff"  ("invite_token_hash") `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP INDEX "public"."IDX_f2f9e96849494dd2a747dc7f44"`);
        await queryRunner.query(`ALTER TABLE "staff" DROP COLUMN "invite_token_expires"`);
        await queryRunner.query(`ALTER TABLE "staff" DROP COLUMN "invite_token_hash"`);
    }

}
