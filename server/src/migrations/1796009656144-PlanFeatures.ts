import { MigrationInterface, QueryRunner } from 'typeorm';

export class PlanFeatures1796009656144 implements MigrationInterface {
  name = 'PlanFeatures1796009656144';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE "public"."plan_features_feature_enum" AS ENUM('family_module_enabled', 'reports_enabled', 'export_enabled')`,
    );
    await queryRunner.query(
      `CREATE TABLE "plan_features" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "plan_id" uuid NOT NULL, "feature" "public"."plan_features_feature_enum" NOT NULL, "enabled" boolean NOT NULL DEFAULT false, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "UQ_20cf780219db0ca28a9f21df1ba" UNIQUE ("plan_id", "feature"), CONSTRAINT "PK_eb2b32d1d93a8b2e96e122e3a77" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `ALTER TABLE "plan_features" ADD CONSTRAINT "FK_b51952483b18fa15334d714a838" FOREIGN KEY ("plan_id") REFERENCES "plans"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "plan_features" DROP CONSTRAINT "FK_b51952483b18fa15334d714a838"`,
    );
    await queryRunner.query(`DROP TABLE "plan_features"`);
    await queryRunner.query(`DROP TYPE "public"."plan_features_feature_enum"`);
  }
}
