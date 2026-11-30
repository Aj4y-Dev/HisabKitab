import { MigrationInterface, QueryRunner } from 'typeorm';

// Backfill note: this migration seeds the 4 plan rows itself (rather
// than relying on `pnpm run seed:plans` having already run) specifically
// so subscriptions.plan_id can be backfilled unconditionally in the same
// migration, regardless of run order relative to the data-seed script.
// seed-plans.ts remains the source of truth for prices/limits going
// forward (it's idempotent and will update these same rows by `type`),
// but plan_id backfill can't depend on a script that may not have run
// yet.
export class PlansEntitlementsAndSubscriptionEvents1796006066539 implements MigrationInterface {
  name = 'PlansEntitlementsAndSubscriptionEvents1796006066539';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE "public"."plans_type_enum" AS ENUM('free', 'basic', 'pro', 'enterprise')`,
    );
    await queryRunner.query(
      `CREATE TABLE "plans" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "type" "public"."plans_type_enum" NOT NULL, "name" character varying NOT NULL, "price_monthly" numeric(10,2) NOT NULL DEFAULT '0', "price_yearly" numeric(10,2) NOT NULL DEFAULT '0', "is_active" boolean NOT NULL DEFAULT true, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_3720521a81c7c24fe9b7202ba61" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_61954b3f43036f3bca500b2c92" ON "plans"  ("type") `,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."plan_entitlements_resource_enum" AS ENUM('business', 'family', 'staff', 'product', 'invoice_monthly')`,
    );
    await queryRunner.query(
      `CREATE TABLE "plan_entitlements" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "plan_id" uuid NOT NULL, "resource" "public"."plan_entitlements_resource_enum" NOT NULL, "limit" integer, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "UQ_23ed75feff47ac8462e3c444835" UNIQUE ("plan_id", "resource"), CONSTRAINT "PK_457e3d0a6af4aaa511844067f33" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."subscription_events_event_type_enum" AS ENUM('TRIAL_STARTED', 'PLAN_CHANGED', 'CANCELLED', 'REACTIVATED', 'EXPIRED')`,
    );
    await queryRunner.query(
      `CREATE TABLE "subscription_events" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "subscription_id" uuid NOT NULL, "account_id" uuid NOT NULL, "event_type" "public"."subscription_events_event_type_enum" NOT NULL, "from_plan_id" uuid, "to_plan_id" uuid, "metadata" jsonb, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_7eb5647aa3071cffad0124bceee" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_9c667bb7d40a49360fb1cfc4a4" ON "subscription_events"  ("subscription_id", "created_at") `,
    );

    // Minimal rows only (name/price are seed-script territory,
    // re-applied by `pnpm run seed:plans` right after this migration
    // — this just needs each `type` to exist so the backfill below
    // has somewhere to point).
    await queryRunner.query(`
            INSERT INTO "plans" ("type", "name") VALUES
                ('free', 'Free'),
                ('basic', 'Basic'),
                ('pro', 'Pro'),
                ('enterprise', 'Enterprise')
        `);

    // plan_id starts nullable so existing rows can be backfilled
    // before the NOT NULL constraint is enforced.
    await queryRunner.query(`ALTER TABLE "subscriptions" ADD "plan_id" uuid`);
    // ::text casts are required — plans.type and subscriptions.planType
    // are two DISTINCT Postgres enum types (even though they share the
    // same 4 labels), and enum-to-enum equality has no operator.
    await queryRunner.query(`
            UPDATE "subscriptions" s
            SET "plan_id" = p."id"
            FROM "plans" p
            WHERE p."type"::text = s."planType"::text
              AND s."plan_id" IS NULL
        `);
    // Defensive fallback for any row whose old planType somehow
    // didn't match a seeded plan (shouldn't happen — PlanType and
    // the plans.type enum are the same 4 values) — defaults to FREE
    // rather than leaving a row that would fail the NOT NULL below.
    await queryRunner.query(`
            UPDATE "subscriptions" s
            SET "plan_id" = (SELECT "id" FROM "plans" WHERE "type" = 'free')
            WHERE s."plan_id" IS NULL
        `);
    await queryRunner.query(
      `ALTER TABLE "subscriptions" ALTER COLUMN "plan_id" SET NOT NULL`,
    );

    await queryRunner.query(
      `ALTER TABLE "subscriptions" ALTER COLUMN "planType" DROP NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "plan_entitlements" ADD CONSTRAINT "FK_1dda069e23e5d1e5da37a06b06e" FOREIGN KEY ("plan_id") REFERENCES "plans"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "subscriptions" ADD CONSTRAINT "FK_e45fca5d912c3a2fab512ac25dc" FOREIGN KEY ("plan_id") REFERENCES "plans"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "subscription_events" ADD CONSTRAINT "FK_485cf051a532ff3a47059d440da" FOREIGN KEY ("subscription_id") REFERENCES "subscriptions"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "subscription_events" DROP CONSTRAINT "FK_485cf051a532ff3a47059d440da"`,
    );
    await queryRunner.query(
      `ALTER TABLE "subscriptions" DROP CONSTRAINT "FK_e45fca5d912c3a2fab512ac25dc"`,
    );
    await queryRunner.query(
      `ALTER TABLE "plan_entitlements" DROP CONSTRAINT "FK_1dda069e23e5d1e5da37a06b06e"`,
    );
    await queryRunner.query(
      `ALTER TABLE "subscriptions" ALTER COLUMN "planType" SET NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "subscriptions" DROP COLUMN "plan_id"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_9c667bb7d40a49360fb1cfc4a4"`,
    );
    await queryRunner.query(`DROP TABLE "subscription_events"`);
    await queryRunner.query(
      `DROP TYPE "public"."subscription_events_event_type_enum"`,
    );
    await queryRunner.query(`DROP TABLE "plan_entitlements"`);
    await queryRunner.query(
      `DROP TYPE "public"."plan_entitlements_resource_enum"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_61954b3f43036f3bca500b2c92"`,
    );
    await queryRunner.query(`DROP TABLE "plans"`);
    await queryRunner.query(`DROP TYPE "public"."plans_type_enum"`);
  }
}
