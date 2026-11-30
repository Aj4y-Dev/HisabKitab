import { MigrationInterface, QueryRunner } from 'typeorm';

export class PurgeDeletedAccountsSchema1796031987062 implements MigrationInterface {
  name = 'PurgeDeletedAccountsSchema1796031987062';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "subscriptions" DROP CONSTRAINT "FK_287688f37035150e3fe11001d3c"`,
    );
    await queryRunner.query(
      `ALTER TABLE "payments" DROP CONSTRAINT "FK_d1d6bb7488342d051d20e48ae1f"`,
    );
    await queryRunner.query(
      `CREATE TABLE "purge_reminders_sent" ("account_id" uuid NOT NULL, "sent_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_90782e8072604a550c8a24fe926" PRIMARY KEY ("account_id"))`,
    );
    await queryRunner.query(`ALTER TABLE "job_runs" ADD "details" jsonb`);
    await queryRunner.query(
      `ALTER TABLE "subscriptions" ALTER COLUMN "accountId" DROP NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "payments" ALTER COLUMN "account_id" DROP NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "subscription_events" ALTER COLUMN "account_id" DROP NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "subscriptions" ADD CONSTRAINT "FK_287688f37035150e3fe11001d3c" FOREIGN KEY ("accountId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "payments" ADD CONSTRAINT "FK_d1d6bb7488342d051d20e48ae1f" FOREIGN KEY ("account_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "payments" DROP CONSTRAINT "FK_d1d6bb7488342d051d20e48ae1f"`,
    );
    await queryRunner.query(
      `ALTER TABLE "subscriptions" DROP CONSTRAINT "FK_287688f37035150e3fe11001d3c"`,
    );
    await queryRunner.query(
      `ALTER TABLE "subscription_events" ALTER COLUMN "account_id" SET NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "payments" ALTER COLUMN "account_id" SET NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "subscriptions" ALTER COLUMN "accountId" SET NOT NULL`,
    );
    await queryRunner.query(`ALTER TABLE "job_runs" DROP COLUMN "details"`);
    await queryRunner.query(`DROP TABLE "purge_reminders_sent"`);
    await queryRunner.query(
      `ALTER TABLE "payments" ADD CONSTRAINT "FK_d1d6bb7488342d051d20e48ae1f" FOREIGN KEY ("account_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "subscriptions" ADD CONSTRAINT "FK_287688f37035150e3fe11001d3c" FOREIGN KEY ("accountId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }
}
