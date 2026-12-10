import { MigrationInterface, QueryRunner } from "typeorm";

export class FamilyMemberAccountIdOptional1796904296972 implements MigrationInterface {
    name = 'FamilyMemberAccountIdOptional1796904296972'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "family_members" ALTER COLUMN "account_id" DROP NOT NULL`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "family_members" ALTER COLUMN "account_id" SET NOT NULL`);
    }

}
