import { MigrationInterface, QueryRunner } from 'typeorm';

export class ScheduledJobs1796026326618 implements MigrationInterface {
  name = 'ScheduledJobs1796026326618';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE "public"."job_runs_status_enum" AS ENUM('RUNNING', 'SUCCESS', 'FAILED', 'SKIPPED')`,
    );
    await queryRunner.query(
      `CREATE TABLE "job_runs" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "job_name" character varying NOT NULL, "status" "public"."job_runs_status_enum" NOT NULL DEFAULT 'RUNNING', "started_at" TIMESTAMP WITH TIME ZONE NOT NULL, "finished_at" TIMESTAMP WITH TIME ZONE, "rows_affected" integer, "error" text, "triggered_by" character varying NOT NULL DEFAULT 'schedule', "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_4d0012c04fcfc287550b76be7e9" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_5e0f27665c50ca2f7f85532ff7" ON "job_runs"  ("job_name", "started_at") `,
    );
    await queryRunner.query(
      `CREATE TABLE "trial_reminders_sent" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "subscription_id" uuid NOT NULL, "days_before_expiry" integer NOT NULL, "sent_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "UQ_a20676b495d1c93ab90c417cd5a" UNIQUE ("subscription_id", "days_before_expiry"), CONSTRAINT "PK_0f0f7329db1140748868bd20dc6" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."usage_snapshots_resource_enum" AS ENUM('business', 'family', 'staff', 'product', 'invoice_monthly')`,
    );
    await queryRunner.query(
      `CREATE TABLE "usage_snapshots" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "account_id" uuid NOT NULL, "resource" "public"."usage_snapshots_resource_enum" NOT NULL, "used" integer NOT NULL, "limit" integer, "snapshot_date" date NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "UQ_f3275e9e47769762fe4231fe856" UNIQUE ("account_id", "resource", "snapshot_date"), CONSTRAINT "PK_c2cf00dd71795744d0f7af78b30" PRIMARY KEY ("id"))`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "usage_snapshots"`);
    await queryRunner.query(
      `DROP TYPE "public"."usage_snapshots_resource_enum"`,
    );
    await queryRunner.query(`DROP TABLE "trial_reminders_sent"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_5e0f27665c50ca2f7f85532ff7"`,
    );
    await queryRunner.query(`DROP TABLE "job_runs"`);
    await queryRunner.query(`DROP TYPE "public"."job_runs_status_enum"`);
  }
}
