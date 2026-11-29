// See src/main.ts for why this has to be the very first statement.
process.env.TZ = 'UTC';

import { DataSource } from 'typeorm';
import * as path from 'path';
import { User } from '../src/auth/entities/auth.entity';
import { PlatformAdmin } from '../src/admin-auth/entities/platform-admin.entity';
import { AdminRole } from '../src/admin-rbac/entities/admin-role.entity';
import { AdminRoleName } from '../src/admin-rbac/enums';
import { assertSafeDatabaseTarget } from './lib/db-safety';

/**
 * One-time move of the legacy users.isSuperadmin/isModerator flags into
 * platform_admins. Per the explicit instruction for this phase: does NOT
 * drop or null out isSuperadmin/isModerator/hashedRefreshToken on the
 * users table — those columns stay as-is (deprecated, not removed) until
 * a separate, explicitly-approved drop migration later.
 *
 * Idempotent — safe to re-run; skips any legacy user whose email already
 * has a platform_admins row.
 *
 * The user's existing bcrypt password hash is copied as-is (both tables
 * use bcrypt), so a migrated admin can log in with their existing tenant
 * password. mfaEnabled is always seeded false — they still have to
 * complete MFA setup (POST /api/admin/v1/auth/setup-mfa then
 * verify-mfa) before getting a real session, same as any other admin.
 *
 * Run with: pnpm run migrate:legacy-admins
 */
async function main() {
  process.loadEnvFile('.env');
  assertSafeDatabaseTarget(process.env.DATABASE_URL, 'migrate-legacy-admins');

  const dataSource = new DataSource({
    type: 'postgres',
    url: process.env.DATABASE_URL,
    // Glob rather than an explicit list — User relates to Business/
    // Family/Staff and TypeORM needs their metadata loaded too.
    entities: [path.join(__dirname, '..', 'src', '**', '*.entity{.ts,.js}')],
  });
  await dataSource.initialize();

  const userRepo = dataSource.getRepository(User);
  const adminRepo = dataSource.getRepository(PlatformAdmin);
  const roleRepo = dataSource.getRepository(AdminRole);

  const superAdminRole = await roleRepo.findOne({
    where: { name: AdminRoleName.SUPER_ADMIN },
  });
  const moderatorRole = await roleRepo.findOne({
    where: { name: AdminRoleName.MODERATOR },
  });

  if (!superAdminRole || !moderatorRole) {
    throw new Error(
      'Admin roles not found — run `pnpm run seed:admin-rbac` first.',
    );
  }

  const legacyAdmins = await userRepo
    .createQueryBuilder('user')
    .addSelect('user.passwordHash')
    .where('user.isSuperadmin = true')
    .orWhere('user.isModerator = true')
    .getMany();

  console.log(`Found ${legacyAdmins.length} legacy admin user(s).`);

  let migrated = 0;
  let skipped = 0;

  for (const user of legacyAdmins) {
    if (!user.email) {
      console.warn(`Skipping user ${user.id} — no email on file.`);
      skipped++;
      continue;
    }

    const existing = await adminRepo.findOne({ where: { email: user.email } });
    if (existing) {
      skipped++;
      continue;
    }

    if (!user.passwordHash) {
      console.warn(
        `Skipping ${user.email} — no password set on the legacy account yet.`,
      );
      skipped++;
      continue;
    }

    const admin = adminRepo.create({
      email: user.email,
      passwordHash: user.passwordHash,
      fullName: user.fullName || user.email,
      roleId: user.isSuperadmin ? superAdminRole.id : moderatorRole.id,
      mfaEnabled: false,
      isActive: user.isActive,
    });
    await adminRepo.save(admin);
    migrated++;
    console.log(
      `Migrated ${user.email} -> platform_admins (${user.isSuperadmin ? 'SUPER_ADMIN' : 'MODERATOR'})`,
    );
  }

  console.log(`Done. Migrated: ${migrated}, skipped: ${skipped}.`);
  await dataSource.destroy();
}

main().catch((err) => {
  console.error('Legacy admin migration failed:', err);
  process.exit(1);
});
