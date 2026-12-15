import { MigrationInterface, QueryRunner } from "typeorm";

export class FamilyMemberInviteFlow1797307298431 implements MigrationInterface {
    name = 'FamilyMemberInviteFlow1797307298431'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "family_members" ADD "invite_token_hash" character varying`);
        await queryRunner.query(`ALTER TABLE "family_members" ADD "invite_token_expires" TIMESTAMP WITH TIME ZONE`);
        await queryRunner.query(`ALTER TABLE "family_members" ALTER COLUMN "status" SET DEFAULT 'ACTIVE'`);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_68c33f3d64caafa50fe7672145" ON "family_members"  ("invite_token_hash") `);
        await queryRunner.query(`ALTER TABLE "family_members" ADD CONSTRAINT "FK_0bb82eed69c26581e0884653814" FOREIGN KEY ("family_id") REFERENCES "families"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "family_members" DROP CONSTRAINT "FK_0bb82eed69c26581e0884653814"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_68c33f3d64caafa50fe7672145"`);
        await queryRunner.query(`ALTER TABLE "family_members" ALTER COLUMN "status" DROP DEFAULT`);
        await queryRunner.query(`ALTER TABLE "family_members" DROP COLUMN "invite_token_expires"`);
        await queryRunner.query(`ALTER TABLE "family_members" DROP COLUMN "invite_token_hash"`);
    }

}
