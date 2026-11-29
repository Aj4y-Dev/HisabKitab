// See src/main.ts for why this has to be the very first statement.
process.env.TZ = 'UTC';

import { DataSource } from 'typeorm';
import * as path from 'path';
import * as bcrypt from 'bcrypt';
import { PlatformAdmin } from '../src/admin-auth/entities/platform-admin.entity';
import { AdminRole } from '../src/admin-rbac/entities/admin-role.entity';
import { AdminRoleName } from '../src/admin-rbac/enums';
import { assertSafeDatabaseTarget } from './lib/db-safety';

/**
 * Creates (or updates the password of) the first SUPER_ADMIN. Deliberately
 * a CLI script, not an HTTP endpoint — there is no "create the first
 * platform admin" route anywhere in the API, by design (an open endpoint
 * for minting SUPER_ADMINs would be a standing attack surface).
 *
 * Reads from env so the password never appears in shell history or a
 * repo file:
 *   SEED_ADMIN_EMAIL, SEED_ADMIN_PASSWORD, SEED_ADMIN_FULL_NAME (optional)
 *
 * Run with: pnpm run seed:super-admin
 */
async function main() {
  process.loadEnvFile('.env');

  const email = process.env.SEED_ADMIN_EMAIL;
  const password = process.env.SEED_ADMIN_PASSWORD;
  const fullName = process.env.SEED_ADMIN_FULL_NAME || 'Super Admin';

  if (!email || !password) {
    throw new Error(
      'SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD must be set in the environment.',
    );
  }
  if (password.length < 12) {
    throw new Error('SEED_ADMIN_PASSWORD must be at least 12 characters.');
  }

  assertSafeDatabaseTarget(process.env.DATABASE_URL, 'seed-super-admin');

  const dataSource = new DataSource({
    type: 'postgres',
    url: process.env.DATABASE_URL,
    // Glob rather than an explicit list — AdminRole/PlatformAdmin relate
    // to entities (AdminRolePermission, etc.) whose metadata TypeORM also
    // needs loaded, and this keeps the script from silently breaking the
    // next time a relation is added.
    entities: [path.join(__dirname, '..', 'src', '**', '*.entity{.ts,.js}')],
  });
  await dataSource.initialize();

  const roleRepo = dataSource.getRepository(AdminRole);
  const adminRepo = dataSource.getRepository(PlatformAdmin);

  const role = await roleRepo.findOne({
    where: { name: AdminRoleName.SUPER_ADMIN },
  });
  if (!role) {
    throw new Error(
      'SUPER_ADMIN role not found — run `pnpm run seed:admin-rbac` first.',
    );
  }

  const passwordHash = await bcrypt.hash(password, 12);

  let admin = await adminRepo.findOne({ where: { email } });
  if (admin) {
    admin.passwordHash = passwordHash;
    admin.roleId = role.id;
    admin.isActive = true;
    await adminRepo.save(admin);
    console.log(`Updated existing SUPER_ADMIN ${email}.`);
  } else {
    admin = adminRepo.create({
      email,
      passwordHash,
      fullName,
      roleId: role.id,
      mfaEnabled: false,
      isActive: true,
    });
    await adminRepo.save(admin);
    console.log(`Created SUPER_ADMIN ${email}.`);
  }

  console.log(
    'Next: log in via POST /api/admin/v1/auth/login, then complete MFA setup via setup-mfa + verify-mfa.',
  );

  await dataSource.destroy();
}

main().catch((err) => {
  console.error('Seeding SUPER_ADMIN failed:', err);
  process.exit(1);
});
