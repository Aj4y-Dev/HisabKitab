import { MigrationInterface, QueryRunner } from 'typeorm';

export class Baseline1795879696237 implements MigrationInterface {
  name = 'Baseline1795879696237';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Not auto-generated: the DB this was generated against already had
    // uuid-ossp enabled (shared cluster with the live "public" schema),
    // so TypeORM saw no diff to produce here. A genuinely fresh database
    // needs this explicitly, since every id column below defaults to
    // uuid_generate_v4().
    await queryRunner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);
    await queryRunner.query(`
            CREATE TABLE "permissions" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "staff_id" uuid NOT NULL,
                "resource" character varying NOT NULL,
                "action" character varying NOT NULL,
                "granted" boolean NOT NULL DEFAULT false,
                CONSTRAINT "UQ_6d5bec0dd1b3eea2fbbb1e860bf" UNIQUE ("staff_id", "resource", "action"),
                CONSTRAINT "PK_920331560282b8bd21bb02290df" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE TABLE "staff" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "business_id" uuid NOT NULL,
                "account_id" uuid,
                "name" character varying NOT NULL,
                "phone" character varying,
                "email" character varying,
                "role" character varying,
                "status" character varying NOT NULL DEFAULT 'INVITED',
                "joined_at" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "PK_e4ee98bb552756c180aec1e854a" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE TABLE "khata_entries" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "business_id" uuid NOT NULL,
                "customer_id" uuid NOT NULL,
                "type" character varying NOT NULL,
                "amount" numeric(14, 2) NOT NULL,
                "balance_after" numeric(14, 2) NOT NULL,
                "reference_id" uuid,
                "notes" text,
                "created_at" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "PK_d306235133ce6b5bba845f0430c" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_2d3bc56cfe5f37c837ddaf7275" ON "khata_entries" ("customer_id", "created_at")
        `);
    await queryRunner.query(`
            CREATE TABLE "categories" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "business_id" uuid NOT NULL,
                "name" character varying NOT NULL,
                "parent_id" uuid,
                CONSTRAINT "PK_24dbc6126a28ff948da33e97d3b" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_91da72e2f6ec2a1c45a8f4aaf3" ON "categories" ("business_id")
        `);
    await queryRunner.query(`
            CREATE TABLE "stock_transactions" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "business_id" uuid NOT NULL,
                "product_id" uuid NOT NULL,
                "type" character varying NOT NULL,
                "quantity" integer NOT NULL,
                "prev_stock" integer NOT NULL,
                "new_stock" integer NOT NULL,
                "reason" text,
                "performed_by" uuid,
                "created_at" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "PK_1aa2430f5ac950c26da6e1ff222" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_bff95f5e0d518199d906f8dcd1" ON "stock_transactions" ("business_id", "created_at")
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_11a5c4c3d644c37476cd945047" ON "stock_transactions" ("product_id", "created_at")
        `);
    await queryRunner.query(`
            CREATE TABLE "products" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "business_id" uuid NOT NULL,
                "category_id" uuid,
                "name" character varying NOT NULL,
                "sku" character varying,
                "barcode" character varying,
                "brand" character varying,
                "unit" character varying,
                "purchase_price" numeric(12, 2) NOT NULL DEFAULT '0',
                "selling_price" numeric(12, 2) NOT NULL DEFAULT '0',
                "tax_rate" numeric(5, 2) NOT NULL DEFAULT '0',
                "description" text,
                "images" jsonb,
                "current_stock" integer NOT NULL DEFAULT '0',
                "min_stock" integer NOT NULL DEFAULT '0',
                "status" character varying NOT NULL DEFAULT 'ACTIVE',
                "created_at" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "PK_0806c755e0aca124e67c0cf6d7d" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_6706ea94d32be01f9272ccc351" ON "products" ("business_id")
        `);
    await queryRunner.query(`
            CREATE UNIQUE INDEX "IDX_44f7bb69efd4b8e361df8ef90e" ON "products" ("business_id", "sku")
            WHERE "sku" IS NOT NULL
        `);
    await queryRunner.query(`
            CREATE TABLE "invoice_items" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "invoice_id" uuid NOT NULL,
                "product_id" uuid NOT NULL,
                "quantity" integer NOT NULL,
                "unit_price" numeric(12, 2) NOT NULL,
                "discount" numeric(12, 2) NOT NULL DEFAULT '0',
                "tax" numeric(12, 2) NOT NULL DEFAULT '0',
                "line_total" numeric(12, 2) NOT NULL,
                CONSTRAINT "PK_53b99f9e0e2945e69de1a12b75a" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE TABLE "invoices" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "business_id" uuid NOT NULL,
                "customer_id" uuid,
                "invoice_number" character varying NOT NULL,
                "subtotal" numeric(14, 2) NOT NULL,
                "tax_amount" numeric(14, 2) NOT NULL DEFAULT '0',
                "discount" numeric(14, 2) NOT NULL DEFAULT '0',
                "total" numeric(14, 2) NOT NULL,
                "payment_method" character varying NOT NULL,
                "status" character varying NOT NULL DEFAULT 'ISSUED',
                "notes" text,
                "created_by" uuid NOT NULL,
                "created_at" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "PK_668cef7c22a427fd822cc1be3ce" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_2eec54e019b63c7d77905aa6cd" ON "invoices" ("business_id", "created_at")
        `);
    await queryRunner.query(`
            CREATE UNIQUE INDEX "IDX_1db3f622aba655815fc0ac821c" ON "invoices" ("business_id", "invoice_number")
        `);
    await queryRunner.query(`
            CREATE TABLE "customers" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "business_id" uuid NOT NULL,
                "name" character varying NOT NULL,
                "phone" character varying,
                "email" character varying,
                "address" text,
                "pan" character varying,
                "notes" text,
                "total_purchases" numeric(14, 2) NOT NULL DEFAULT '0',
                "total_credit" numeric(14, 2) NOT NULL DEFAULT '0',
                "total_payments" numeric(14, 2) NOT NULL DEFAULT '0',
                "outstanding" numeric(14, 2) NOT NULL DEFAULT '0',
                "created_at" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "PK_133ec679a801fab5e070f73d3ea" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE TABLE "purchase_items" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "purchase_id" uuid NOT NULL,
                "product_id" uuid NOT NULL,
                "quantity" integer NOT NULL,
                "unit_cost" numeric(12, 2) NOT NULL,
                "line_total" numeric(12, 2) NOT NULL,
                CONSTRAINT "PK_e3d9bea880baad86ff6de3290da" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE TABLE "purchases" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "business_id" uuid NOT NULL,
                "supplier_id" uuid NOT NULL,
                "purchase_date" date NOT NULL,
                "subtotal" numeric(14, 2) NOT NULL,
                "tax" numeric(14, 2) NOT NULL DEFAULT '0',
                "discount" numeric(14, 2) NOT NULL DEFAULT '0',
                "total" numeric(14, 2) NOT NULL,
                "payment_status" character varying NOT NULL DEFAULT 'UNPAID',
                "amount_paid" numeric(14, 2) NOT NULL DEFAULT '0',
                "status" character varying NOT NULL DEFAULT 'ORDERED',
                "created_at" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "PK_1d55032f37a34c6eceacbbca6b8" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_f146e5cf3e9020769955a9daa1" ON "purchases" ("business_id", "created_at")
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_e8a2a414622ffc619ca396d90d" ON "purchases" ("business_id")
        `);
    await queryRunner.query(`
            CREATE TABLE "suppliers" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "business_id" uuid NOT NULL,
                "name" character varying NOT NULL,
                "company" character varying,
                "phone" character varying,
                "email" character varying,
                "address" text,
                "pan" character varying,
                "outstanding" numeric(14, 2) NOT NULL DEFAULT '0',
                "status" character varying NOT NULL DEFAULT 'ACTIVE',
                CONSTRAINT "PK_b70ac51766a9e3144f778cfe81e" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_b03cdb57ba2af2a4d185d8e81f" ON "suppliers" ("business_id")
        `);
    await queryRunner.query(`
            CREATE TABLE "expenses" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "business_id" uuid NOT NULL,
                "category" character varying,
                "amount" numeric(14, 2) NOT NULL,
                "date" date NOT NULL,
                "description" text,
                "attachment_url" character varying,
                "created_by" uuid NOT NULL,
                CONSTRAINT "PK_94c3ceb17e3140abc9282c20610" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE TABLE "businesses" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "account_id" uuid NOT NULL,
                "name" character varying NOT NULL,
                "pan_number" character varying,
                "vat_number" character varying,
                "reg_number" character varying,
                "logo_url" character varying,
                "business_type" character varying,
                "industry" character varying,
                "currency" character varying,
                "timezone" character varying,
                "language" character varying,
                "fiscal_year" character varying,
                "address" text,
                "contact_number" character varying,
                "email" character varying,
                "website" character varying,
                "status" character varying NOT NULL DEFAULT 'ACTIVE',
                "created_at" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "PK_bc1bf63498dd2368ce3dc8686e8" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE TYPE "users_registrationstatus_enum" AS ENUM(
                'pending_plan',
                'pending_verification',
                'pending_password',
                'completed'
            )
        `);
    await queryRunner.query(`
            CREATE TYPE "users_intendedtenanttype_enum" AS ENUM('business', 'family')
        `);
    await queryRunner.query(`
            CREATE TABLE "users" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "phone" character varying,
                "email" character varying,
                "fullName" character varying,
                "passwordHash" character varying,
                "passwordResetToken" character varying,
                "passwordResetExpires" TIMESTAMP,
                "isVerified" boolean NOT NULL DEFAULT false,
                "registrationStatus" "users_registrationstatus_enum" NOT NULL DEFAULT 'pending_plan',
                "intendedTenantType" "users_intendedtenanttype_enum",
                "isSuperadmin" boolean NOT NULL DEFAULT false,
                "isModerator" boolean NOT NULL DEFAULT false,
                "isActive" boolean NOT NULL DEFAULT false,
                "hashedRefreshToken" character varying,
                "lastLoginAt" TIMESTAMP,
                "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
                "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "UQ_a000cca60bcf04454e727699490" UNIQUE ("phone"),
                CONSTRAINT "UQ_97672ac88f789774dd47f7c8be3" UNIQUE ("email"),
                CONSTRAINT "PK_a3ffb1c0c8416b9fc6f907b7433" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE UNIQUE INDEX "IDX_a000cca60bcf04454e72769949" ON "users" ("phone")
        `);
    await queryRunner.query(`
            CREATE UNIQUE INDEX "IDX_97672ac88f789774dd47f7c8be" ON "users" ("email")
        `);
    await queryRunner.query(`
            CREATE TABLE "goal_contributions" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "goal_id" uuid NOT NULL,
                "member_id" uuid NOT NULL,
                "amount" numeric(14, 2) NOT NULL,
                "date" TIMESTAMP NOT NULL,
                CONSTRAINT "PK_33413874ace4630a4451a4f4bda" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_4236120339dedaa982ef921bcb" ON "goal_contributions" ("goal_id", "date")
        `);
    await queryRunner.query(`
            CREATE TABLE "family_incomes" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "family_id" uuid NOT NULL,
                "member_id" uuid NOT NULL,
                "source" character varying,
                "amount" numeric(14, 2) NOT NULL,
                "date" date NOT NULL,
                "category" character varying,
                "notes" text,
                CONSTRAINT "PK_c2311a4124f079de30d7e66d67e" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE TABLE "family_expenses" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "family_id" uuid NOT NULL,
                "member_id" uuid,
                "amount" numeric(14, 2) NOT NULL,
                "category" character varying,
                "date" date NOT NULL,
                "payment_method" character varying,
                "is_shared" boolean NOT NULL DEFAULT false,
                "shared_with" jsonb,
                "attachment_url" character varying,
                "notes" text,
                CONSTRAINT "PK_a82ea4b7a2feb7e3e2defd52c1c" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE TABLE "budgets" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "family_id" uuid NOT NULL,
                "member_id" uuid,
                "category" character varying,
                "limit_amount" numeric(14, 2) NOT NULL,
                "period" character varying NOT NULL,
                "start_date" date NOT NULL,
                "end_date" date,
                CONSTRAINT "PK_9c8a51748f82387644b773da482" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE TABLE "bills" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "family_id" uuid NOT NULL,
                "name" character varying NOT NULL,
                "amount" numeric(14, 2) NOT NULL,
                "frequency" character varying NOT NULL,
                "due_date" date NOT NULL,
                "paid_by" uuid,
                "status" character varying NOT NULL DEFAULT 'PENDING',
                "next_due" date,
                CONSTRAINT "PK_a56215dfcb525755ec832cc80b7" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE TABLE "loans" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "family_id" uuid NOT NULL,
                "member_id" uuid,
                "type" character varying NOT NULL,
                "lender" character varying,
                "principal" numeric(14, 2) NOT NULL,
                "interest_rate" numeric(5, 2),
                "emi_amount" numeric(14, 2),
                "remaining" numeric(14, 2) NOT NULL,
                "due_date" date,
                "status" character varying NOT NULL DEFAULT 'ACTIVE',
                CONSTRAINT "PK_5c6942c1e13e4de135c5203ee61" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE TABLE "family_members" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "family_id" uuid NOT NULL,
                "account_id" uuid NOT NULL,
                "name" character varying NOT NULL,
                "relationship" character varying,
                "email" character varying,
                "phone" character varying,
                "dob" date,
                "occupation" character varying,
                "monthly_income" numeric,
                "role" character varying,
                "status" character varying,
                "joined_at" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "PK_186da7c7fcbf23775fdd888a747" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE TABLE "savings_goals" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "family_id" uuid NOT NULL,
                "name" character varying NOT NULL,
                "type" character varying,
                "owner_id" uuid,
                "target_amount" numeric(14, 2) NOT NULL,
                "current_balance" numeric(14, 2) NOT NULL DEFAULT '0',
                "expected_date" date,
                "status" character varying NOT NULL DEFAULT 'ACTIVE',
                CONSTRAINT "PK_4f1e133521cfbf2b4252bd8f09d" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE TABLE "families" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "account_id" uuid NOT NULL,
                "name" character varying NOT NULL,
                "photo_url" character varying,
                "country" character varying,
                "currency" character varying,
                "timezone" character varying,
                "language" character varying,
                "address" text,
                "description" text,
                "privacy_mode" character varying NOT NULL DEFAULT 'PRIVATE',
                "created_at" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "PK_70414ac0c8f45664cf71324b9bb" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE TABLE "allowances" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "family_id" uuid NOT NULL,
                "child_id" uuid NOT NULL,
                "parent_id" uuid NOT NULL,
                "amount" numeric(12, 2) NOT NULL,
                "period" character varying NOT NULL,
                "spending_limit" numeric(12, 2),
                "start_date" date NOT NULL,
                CONSTRAINT "PK_3731e781e7c4e932ba4d4213ac1" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE TABLE "audit_logs" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "workspace_type" character varying NOT NULL,
                "workspace_id" uuid NOT NULL,
                "actor_id" uuid,
                "action" character varying NOT NULL,
                "entity_type" character varying,
                "entity_id" uuid,
                "ip_address" character varying,
                "device_info" character varying,
                "created_at" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "PK_1bb179d048bbc581caa3b013439" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_7421efc125d95e413657efa3c6" ON "audit_logs" ("entity_type", "entity_id")
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_4a85d553dbb4006bd350ab6f88" ON "audit_logs" ("actor_id", "created_at")
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_0bafc77088088e551627162c71" ON "audit_logs" ("workspace_type", "workspace_id", "created_at")
        `);
    await queryRunner.query(`
            CREATE TABLE "email_otps" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "email" character varying NOT NULL,
                "otp" character varying NOT NULL,
                "expiresAt" TIMESTAMP NOT NULL,
                "used" boolean NOT NULL DEFAULT false,
                "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "PK_c66a6bae8086377ae2b0f5b177e" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE TYPE "subscriptions_plantype_enum" AS ENUM('free', 'basic', 'pro', 'enterprise')
        `);
    await queryRunner.query(`
            CREATE TYPE "subscriptions_billingcycle_enum" AS ENUM('monthly', 'yearly')
        `);
    await queryRunner.query(`
            CREATE TYPE "subscriptions_status_enum" AS ENUM('active', 'trial', 'expired', 'cancelled')
        `);
    await queryRunner.query(`
            CREATE TABLE "subscriptions" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "accountId" uuid NOT NULL,
                "planType" "subscriptions_plantype_enum" NOT NULL,
                "billingCycle" "subscriptions_billingcycle_enum" NOT NULL,
                "status" "subscriptions_status_enum" NOT NULL DEFAULT 'trial',
                "startsAt" TIMESTAMP NOT NULL,
                "expiresAt" TIMESTAMP NOT NULL,
                "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
                "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "PK_a87248d73155605cf782be9ee5e" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_287688f37035150e3fe11001d3" ON "subscriptions" ("accountId")
        `);
    await queryRunner.query(`
            CREATE TABLE "supplier_transactions" (
                "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
                "business_id" uuid NOT NULL,
                "supplier_id" uuid NOT NULL,
                "type" character varying NOT NULL,
                "amount" numeric(14, 2) NOT NULL,
                "balance_after" numeric(14, 2) NOT NULL,
                "purchase_id" uuid,
                "reason" text,
                "created_at" TIMESTAMP NOT NULL DEFAULT now(),
                CONSTRAINT "PK_07277cd9136b41b11590c5b74f0" PRIMARY KEY ("id")
            )
        `);
    await queryRunner.query(`
            CREATE INDEX "IDX_5b8b5ecb10e23c08f8b6ac65a3" ON "supplier_transactions" ("supplier_id", "created_at")
        `);
    await queryRunner.query(`
            ALTER TABLE "permissions"
            ADD CONSTRAINT "FK_b82f7ec2f665d2a80d30128cbd7" FOREIGN KEY ("staff_id") REFERENCES "staff"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "staff"
            ADD CONSTRAINT "FK_c78e4999feaf19a95765ef79d94" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "staff"
            ADD CONSTRAINT "FK_4d2399aabd15dae3014759ae87d" FOREIGN KEY ("account_id") REFERENCES "users"("id") ON DELETE
            SET NULL ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "khata_entries"
            ADD CONSTRAINT "FK_177e5a1e974bb6c539a91a29f3a" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "khata_entries"
            ADD CONSTRAINT "FK_9ee780d952d3c866068ec99dde1" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "categories"
            ADD CONSTRAINT "FK_91da72e2f6ec2a1c45a8f4aaf30" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "categories"
            ADD CONSTRAINT "FK_88cea2dc9c31951d06437879b40" FOREIGN KEY ("parent_id") REFERENCES "categories"("id") ON DELETE
            SET NULL ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "stock_transactions"
            ADD CONSTRAINT "FK_5f32ba25d5bfda7bdbe499db424" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "stock_transactions"
            ADD CONSTRAINT "FK_76393785410b1df65a9b38a714e" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "stock_transactions"
            ADD CONSTRAINT "FK_c6eeb4d6f861cdf03ae2e64bba1" FOREIGN KEY ("performed_by") REFERENCES "users"("id") ON DELETE NO ACTION ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "products"
            ADD CONSTRAINT "FK_6706ea94d32be01f9272ccc3512" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "products"
            ADD CONSTRAINT "FK_9a5f6868c96e0069e699f33e124" FOREIGN KEY ("category_id") REFERENCES "categories"("id") ON DELETE
            SET NULL ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "invoice_items"
            ADD CONSTRAINT "FK_dc991d555664682cfe892eea2c1" FOREIGN KEY ("invoice_id") REFERENCES "invoices"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "invoice_items"
            ADD CONSTRAINT "FK_5a76734b5eead0967cf6ee3abc0" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "invoices"
            ADD CONSTRAINT "FK_8f96c84343bd7d6cb4374e9788f" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "invoices"
            ADD CONSTRAINT "FK_65e3145f317bd655481d3f96c74" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE
            SET NULL ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "invoices"
            ADD CONSTRAINT "FK_39a202af5d1dd1744458820ecb5" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE NO ACTION ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "customers"
            ADD CONSTRAINT "FK_c04b1ab3076e753f96c64318286" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "purchase_items"
            ADD CONSTRAINT "FK_607211d59b13e705a673a999ab5" FOREIGN KEY ("purchase_id") REFERENCES "purchases"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "purchase_items"
            ADD CONSTRAINT "FK_43694b2fa800ce38d2da9ce74d6" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "purchases"
            ADD CONSTRAINT "FK_e8a2a414622ffc619ca396d90dd" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "purchases"
            ADD CONSTRAINT "FK_d5fec047f705d5b510c19379b95" FOREIGN KEY ("supplier_id") REFERENCES "suppliers"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "suppliers"
            ADD CONSTRAINT "FK_b03cdb57ba2af2a4d185d8e81f5" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "expenses"
            ADD CONSTRAINT "FK_ef28e0814977f1c47575f0814c7" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "expenses"
            ADD CONSTRAINT "FK_7c0c012c2f8e6578277c239ee61" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE NO ACTION ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "businesses"
            ADD CONSTRAINT "FK_b74725062baa5166f2eaf6569d9" FOREIGN KEY ("account_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "goal_contributions"
            ADD CONSTRAINT "FK_a3486f892fb14eceb63fd37d492" FOREIGN KEY ("goal_id") REFERENCES "savings_goals"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "goal_contributions"
            ADD CONSTRAINT "FK_6b548410cececada4e47cc1c3f9" FOREIGN KEY ("member_id") REFERENCES "family_members"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "family_incomes"
            ADD CONSTRAINT "FK_4585f6f7b0973311be454a9ad87" FOREIGN KEY ("family_id") REFERENCES "families"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "family_incomes"
            ADD CONSTRAINT "FK_bc8801705c6268910e77bd5bc7b" FOREIGN KEY ("member_id") REFERENCES "family_members"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "family_expenses"
            ADD CONSTRAINT "FK_25e9ef8b11ab1dd7a160f48ab24" FOREIGN KEY ("family_id") REFERENCES "families"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "family_expenses"
            ADD CONSTRAINT "FK_bd926d8ede303c6184db58ecd5a" FOREIGN KEY ("member_id") REFERENCES "family_members"("id") ON DELETE
            SET NULL ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "budgets"
            ADD CONSTRAINT "FK_04ea3c08d98310c4aa4f657ed99" FOREIGN KEY ("family_id") REFERENCES "families"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "budgets"
            ADD CONSTRAINT "FK_99fd2348978dc4e5a5d76d58d1f" FOREIGN KEY ("member_id") REFERENCES "family_members"("id") ON DELETE
            SET NULL ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "bills"
            ADD CONSTRAINT "FK_f8a1bdc9fdcc2851da9bf0f25b6" FOREIGN KEY ("family_id") REFERENCES "families"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "bills"
            ADD CONSTRAINT "FK_3972aff0f34952f52c357c9ca9c" FOREIGN KEY ("paid_by") REFERENCES "family_members"("id") ON DELETE
            SET NULL ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "loans"
            ADD CONSTRAINT "FK_1fba89f20c5967a6ddb0fcd527f" FOREIGN KEY ("family_id") REFERENCES "families"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "loans"
            ADD CONSTRAINT "FK_7f4f9757fb65bb6aad252ea1f76" FOREIGN KEY ("member_id") REFERENCES "family_members"("id") ON DELETE
            SET NULL ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "savings_goals"
            ADD CONSTRAINT "FK_dd1b9662799ffc716dcd0214e0d" FOREIGN KEY ("family_id") REFERENCES "families"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "savings_goals"
            ADD CONSTRAINT "FK_2791f4db98a3800c419af78109e" FOREIGN KEY ("owner_id") REFERENCES "family_members"("id") ON DELETE
            SET NULL ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "families"
            ADD CONSTRAINT "FK_8d02799df03749d5765d6b2213a" FOREIGN KEY ("account_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "allowances"
            ADD CONSTRAINT "FK_1bd096bf2b87666f8021e14c071" FOREIGN KEY ("family_id") REFERENCES "families"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "allowances"
            ADD CONSTRAINT "FK_486c12e789c3bc1cfa19f0b49a9" FOREIGN KEY ("child_id") REFERENCES "family_members"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "allowances"
            ADD CONSTRAINT "FK_1d5ba0d9b3ab9cec32ee7e5f1e8" FOREIGN KEY ("parent_id") REFERENCES "family_members"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "subscriptions"
            ADD CONSTRAINT "FK_287688f37035150e3fe11001d3c" FOREIGN KEY ("accountId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "supplier_transactions"
            ADD CONSTRAINT "FK_23d3be5420f090d86b8e210ce90" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
    await queryRunner.query(`
            ALTER TABLE "supplier_transactions"
            ADD CONSTRAINT "FK_dc02a10c9088932819c39de6637" FOREIGN KEY ("supplier_id") REFERENCES "suppliers"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
            ALTER TABLE "supplier_transactions" DROP CONSTRAINT "FK_dc02a10c9088932819c39de6637"
        `);
    await queryRunner.query(`
            ALTER TABLE "supplier_transactions" DROP CONSTRAINT "FK_23d3be5420f090d86b8e210ce90"
        `);
    await queryRunner.query(`
            ALTER TABLE "subscriptions" DROP CONSTRAINT "FK_287688f37035150e3fe11001d3c"
        `);
    await queryRunner.query(`
            ALTER TABLE "allowances" DROP CONSTRAINT "FK_1d5ba0d9b3ab9cec32ee7e5f1e8"
        `);
    await queryRunner.query(`
            ALTER TABLE "allowances" DROP CONSTRAINT "FK_486c12e789c3bc1cfa19f0b49a9"
        `);
    await queryRunner.query(`
            ALTER TABLE "allowances" DROP CONSTRAINT "FK_1bd096bf2b87666f8021e14c071"
        `);
    await queryRunner.query(`
            ALTER TABLE "families" DROP CONSTRAINT "FK_8d02799df03749d5765d6b2213a"
        `);
    await queryRunner.query(`
            ALTER TABLE "savings_goals" DROP CONSTRAINT "FK_2791f4db98a3800c419af78109e"
        `);
    await queryRunner.query(`
            ALTER TABLE "savings_goals" DROP CONSTRAINT "FK_dd1b9662799ffc716dcd0214e0d"
        `);
    await queryRunner.query(`
            ALTER TABLE "loans" DROP CONSTRAINT "FK_7f4f9757fb65bb6aad252ea1f76"
        `);
    await queryRunner.query(`
            ALTER TABLE "loans" DROP CONSTRAINT "FK_1fba89f20c5967a6ddb0fcd527f"
        `);
    await queryRunner.query(`
            ALTER TABLE "bills" DROP CONSTRAINT "FK_3972aff0f34952f52c357c9ca9c"
        `);
    await queryRunner.query(`
            ALTER TABLE "bills" DROP CONSTRAINT "FK_f8a1bdc9fdcc2851da9bf0f25b6"
        `);
    await queryRunner.query(`
            ALTER TABLE "budgets" DROP CONSTRAINT "FK_99fd2348978dc4e5a5d76d58d1f"
        `);
    await queryRunner.query(`
            ALTER TABLE "budgets" DROP CONSTRAINT "FK_04ea3c08d98310c4aa4f657ed99"
        `);
    await queryRunner.query(`
            ALTER TABLE "family_expenses" DROP CONSTRAINT "FK_bd926d8ede303c6184db58ecd5a"
        `);
    await queryRunner.query(`
            ALTER TABLE "family_expenses" DROP CONSTRAINT "FK_25e9ef8b11ab1dd7a160f48ab24"
        `);
    await queryRunner.query(`
            ALTER TABLE "family_incomes" DROP CONSTRAINT "FK_bc8801705c6268910e77bd5bc7b"
        `);
    await queryRunner.query(`
            ALTER TABLE "family_incomes" DROP CONSTRAINT "FK_4585f6f7b0973311be454a9ad87"
        `);
    await queryRunner.query(`
            ALTER TABLE "goal_contributions" DROP CONSTRAINT "FK_6b548410cececada4e47cc1c3f9"
        `);
    await queryRunner.query(`
            ALTER TABLE "goal_contributions" DROP CONSTRAINT "FK_a3486f892fb14eceb63fd37d492"
        `);
    await queryRunner.query(`
            ALTER TABLE "businesses" DROP CONSTRAINT "FK_b74725062baa5166f2eaf6569d9"
        `);
    await queryRunner.query(`
            ALTER TABLE "expenses" DROP CONSTRAINT "FK_7c0c012c2f8e6578277c239ee61"
        `);
    await queryRunner.query(`
            ALTER TABLE "expenses" DROP CONSTRAINT "FK_ef28e0814977f1c47575f0814c7"
        `);
    await queryRunner.query(`
            ALTER TABLE "suppliers" DROP CONSTRAINT "FK_b03cdb57ba2af2a4d185d8e81f5"
        `);
    await queryRunner.query(`
            ALTER TABLE "purchases" DROP CONSTRAINT "FK_d5fec047f705d5b510c19379b95"
        `);
    await queryRunner.query(`
            ALTER TABLE "purchases" DROP CONSTRAINT "FK_e8a2a414622ffc619ca396d90dd"
        `);
    await queryRunner.query(`
            ALTER TABLE "purchase_items" DROP CONSTRAINT "FK_43694b2fa800ce38d2da9ce74d6"
        `);
    await queryRunner.query(`
            ALTER TABLE "purchase_items" DROP CONSTRAINT "FK_607211d59b13e705a673a999ab5"
        `);
    await queryRunner.query(`
            ALTER TABLE "customers" DROP CONSTRAINT "FK_c04b1ab3076e753f96c64318286"
        `);
    await queryRunner.query(`
            ALTER TABLE "invoices" DROP CONSTRAINT "FK_39a202af5d1dd1744458820ecb5"
        `);
    await queryRunner.query(`
            ALTER TABLE "invoices" DROP CONSTRAINT "FK_65e3145f317bd655481d3f96c74"
        `);
    await queryRunner.query(`
            ALTER TABLE "invoices" DROP CONSTRAINT "FK_8f96c84343bd7d6cb4374e9788f"
        `);
    await queryRunner.query(`
            ALTER TABLE "invoice_items" DROP CONSTRAINT "FK_5a76734b5eead0967cf6ee3abc0"
        `);
    await queryRunner.query(`
            ALTER TABLE "invoice_items" DROP CONSTRAINT "FK_dc991d555664682cfe892eea2c1"
        `);
    await queryRunner.query(`
            ALTER TABLE "products" DROP CONSTRAINT "FK_9a5f6868c96e0069e699f33e124"
        `);
    await queryRunner.query(`
            ALTER TABLE "products" DROP CONSTRAINT "FK_6706ea94d32be01f9272ccc3512"
        `);
    await queryRunner.query(`
            ALTER TABLE "stock_transactions" DROP CONSTRAINT "FK_c6eeb4d6f861cdf03ae2e64bba1"
        `);
    await queryRunner.query(`
            ALTER TABLE "stock_transactions" DROP CONSTRAINT "FK_76393785410b1df65a9b38a714e"
        `);
    await queryRunner.query(`
            ALTER TABLE "stock_transactions" DROP CONSTRAINT "FK_5f32ba25d5bfda7bdbe499db424"
        `);
    await queryRunner.query(`
            ALTER TABLE "categories" DROP CONSTRAINT "FK_88cea2dc9c31951d06437879b40"
        `);
    await queryRunner.query(`
            ALTER TABLE "categories" DROP CONSTRAINT "FK_91da72e2f6ec2a1c45a8f4aaf30"
        `);
    await queryRunner.query(`
            ALTER TABLE "khata_entries" DROP CONSTRAINT "FK_9ee780d952d3c866068ec99dde1"
        `);
    await queryRunner.query(`
            ALTER TABLE "khata_entries" DROP CONSTRAINT "FK_177e5a1e974bb6c539a91a29f3a"
        `);
    await queryRunner.query(`
            ALTER TABLE "staff" DROP CONSTRAINT "FK_4d2399aabd15dae3014759ae87d"
        `);
    await queryRunner.query(`
            ALTER TABLE "staff" DROP CONSTRAINT "FK_c78e4999feaf19a95765ef79d94"
        `);
    await queryRunner.query(`
            ALTER TABLE "permissions" DROP CONSTRAINT "FK_b82f7ec2f665d2a80d30128cbd7"
        `);
    await queryRunner.query(`
            DROP INDEX "IDX_5b8b5ecb10e23c08f8b6ac65a3"
        `);
    await queryRunner.query(`
            DROP TABLE "supplier_transactions"
        `);
    await queryRunner.query(`
            DROP INDEX "IDX_287688f37035150e3fe11001d3"
        `);
    await queryRunner.query(`
            DROP TABLE "subscriptions"
        `);
    await queryRunner.query(`
            DROP TYPE "subscriptions_status_enum"
        `);
    await queryRunner.query(`
            DROP TYPE "subscriptions_billingcycle_enum"
        `);
    await queryRunner.query(`
            DROP TYPE "subscriptions_plantype_enum"
        `);
    await queryRunner.query(`
            DROP TABLE "email_otps"
        `);
    await queryRunner.query(`
            DROP INDEX "IDX_0bafc77088088e551627162c71"
        `);
    await queryRunner.query(`
            DROP INDEX "IDX_4a85d553dbb4006bd350ab6f88"
        `);
    await queryRunner.query(`
            DROP INDEX "IDX_7421efc125d95e413657efa3c6"
        `);
    await queryRunner.query(`
            DROP TABLE "audit_logs"
        `);
    await queryRunner.query(`
            DROP TABLE "allowances"
        `);
    await queryRunner.query(`
            DROP TABLE "families"
        `);
    await queryRunner.query(`
            DROP TABLE "savings_goals"
        `);
    await queryRunner.query(`
            DROP TABLE "family_members"
        `);
    await queryRunner.query(`
            DROP TABLE "loans"
        `);
    await queryRunner.query(`
            DROP TABLE "bills"
        `);
    await queryRunner.query(`
            DROP TABLE "budgets"
        `);
    await queryRunner.query(`
            DROP TABLE "family_expenses"
        `);
    await queryRunner.query(`
            DROP TABLE "family_incomes"
        `);
    await queryRunner.query(`
            DROP INDEX "IDX_4236120339dedaa982ef921bcb"
        `);
    await queryRunner.query(`
            DROP TABLE "goal_contributions"
        `);
    await queryRunner.query(`
            DROP INDEX "IDX_97672ac88f789774dd47f7c8be"
        `);
    await queryRunner.query(`
            DROP INDEX "IDX_a000cca60bcf04454e72769949"
        `);
    await queryRunner.query(`
            DROP TABLE "users"
        `);
    await queryRunner.query(`
            DROP TYPE "users_intendedtenanttype_enum"
        `);
    await queryRunner.query(`
            DROP TYPE "users_registrationstatus_enum"
        `);
    await queryRunner.query(`
            DROP TABLE "businesses"
        `);
    await queryRunner.query(`
            DROP TABLE "expenses"
        `);
    await queryRunner.query(`
            DROP INDEX "IDX_b03cdb57ba2af2a4d185d8e81f"
        `);
    await queryRunner.query(`
            DROP TABLE "suppliers"
        `);
    await queryRunner.query(`
            DROP INDEX "IDX_e8a2a414622ffc619ca396d90d"
        `);
    await queryRunner.query(`
            DROP INDEX "IDX_f146e5cf3e9020769955a9daa1"
        `);
    await queryRunner.query(`
            DROP TABLE "purchases"
        `);
    await queryRunner.query(`
            DROP TABLE "purchase_items"
        `);
    await queryRunner.query(`
            DROP TABLE "customers"
        `);
    await queryRunner.query(`
            DROP INDEX "IDX_1db3f622aba655815fc0ac821c"
        `);
    await queryRunner.query(`
            DROP INDEX "IDX_2eec54e019b63c7d77905aa6cd"
        `);
    await queryRunner.query(`
            DROP TABLE "invoices"
        `);
    await queryRunner.query(`
            DROP TABLE "invoice_items"
        `);
    await queryRunner.query(`
            DROP INDEX "IDX_44f7bb69efd4b8e361df8ef90e"
        `);
    await queryRunner.query(`
            DROP INDEX "IDX_6706ea94d32be01f9272ccc351"
        `);
    await queryRunner.query(`
            DROP TABLE "products"
        `);
    await queryRunner.query(`
            DROP INDEX "IDX_11a5c4c3d644c37476cd945047"
        `);
    await queryRunner.query(`
            DROP INDEX "IDX_bff95f5e0d518199d906f8dcd1"
        `);
    await queryRunner.query(`
            DROP TABLE "stock_transactions"
        `);
    await queryRunner.query(`
            DROP INDEX "IDX_91da72e2f6ec2a1c45a8f4aaf3"
        `);
    await queryRunner.query(`
            DROP TABLE "categories"
        `);
    await queryRunner.query(`
            DROP INDEX "IDX_2d3bc56cfe5f37c837ddaf7275"
        `);
    await queryRunner.query(`
            DROP TABLE "khata_entries"
        `);
    await queryRunner.query(`
            DROP TABLE "staff"
        `);
    await queryRunner.query(`
            DROP TABLE "permissions"
        `);
  }
}
