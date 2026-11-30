// See src/main.ts for why this has to be the very first statement.
process.env.TZ = 'UTC';

import { DataSource } from 'typeorm';
import { AdminRole } from '../src/admin-rbac/entities/admin-role.entity';
import { AdminRolePermission } from '../src/admin-rbac/entities/admin-role-permission.entity';
import { AdminRoleName } from '../src/admin-rbac/enums';
import { assertSafeDatabaseTarget } from './lib/db-safety';

/**
 * Seeds the 5 fixed admin roles and their resource:action permission
 * grants. Idempotent — safe to re-run; it only inserts grants that don't
 * already exist and never deletes a grant it didn't just verify is
 * missing (so hand-added permissions aren't clobbered by a re-run).
 *
 * Run with: pnpm run seed:admin-rbac
 *
 * This is reference/business DATA, not a schema change — intentionally
 * NOT a migration (the project's rule is migrations for schema changes;
 * role/permission rows are app data, same category as the plan seeds
 * that will land in a later phase).
 */

const PERMISSION_MATRIX: Record<AdminRoleName, [string, string][]> = {
  [AdminRoleName.SUPER_ADMIN]: [['*', '*']],
  [AdminRoleName.SUPPORT]: [
    ['accounts', 'list'],
    ['accounts', 'read'],
    ['accounts', 'suspend'],
    ['accounts', 'reactivate'],
    ['accounts', 'force_logout'],
    ['accounts', 'send_password_reset'],
    ['accounts', 'resend_verification'],
    ['accounts', 'impersonate'],
    ['accounts', 'delete'],
    ['accounts', 'restore'],
    ['workspaces', 'list'],
    ['workspaces', 'read'],
    ['tickets', 'list'],
    ['tickets', 'read'],
    ['tickets', 'reply'],
    ['tickets', 'assign'],
    ['tickets', 'change_status'],
    ['dashboard', 'read'],
    ['audit', 'read'],
  ],
  [AdminRoleName.BILLING]: [
    ['subscriptions', 'list'],
    ['subscriptions', 'read'],
    ['subscriptions', 'override'],
    ['subscriptions', 'extend_trial'],
    ['subscriptions', 'cancel'],
    ['payments', 'list'],
    ['payments', 'read'],
    ['payments', 'refund'],
    ['plans', 'list'],
    ['plans', 'read'],
    ['dashboard', 'read'],
    ['accounts', 'list'],
    ['accounts', 'read'],
  ],
  [AdminRoleName.MODERATOR]: [
    ['workspaces', 'list'],
    ['workspaces', 'read'],
    ['workspaces', 'suspend'],
    ['workspaces', 'reactivate'],
    ['tickets', 'list'],
    ['tickets', 'read'],
    ['tickets', 'reply'],
    ['tickets', 'assign'],
    ['tickets', 'change_status'],
    ['audit', 'read'],
    ['accounts', 'list'],
    ['accounts', 'read'],
  ],
  [AdminRoleName.ANALYST]: [
    ['dashboard', 'read'],
    ['accounts', 'list'],
    ['accounts', 'read'],
    ['workspaces', 'list'],
    ['workspaces', 'read'],
    ['audit', 'read'],
    ['system', 'read'],
  ],
};

async function main() {
  process.loadEnvFile('.env');
  assertSafeDatabaseTarget(process.env.DATABASE_URL, 'seed-admin-rbac');

  const dataSource = new DataSource({
    type: 'postgres',
    url: process.env.DATABASE_URL,
    entities: [AdminRole, AdminRolePermission],
  });
  await dataSource.initialize();

  const roleRepo = dataSource.getRepository(AdminRole);
  const permRepo = dataSource.getRepository(AdminRolePermission);

  for (const roleName of Object.values(AdminRoleName)) {
    let role = await roleRepo.findOne({ where: { name: roleName } });
    if (!role) {
      role = await roleRepo.save(roleRepo.create({ name: roleName }));
      console.log(`Created role ${roleName}`);
    }

    const grants = PERMISSION_MATRIX[roleName];
    for (const [resource, action] of grants) {
      const exists = await permRepo.exists({
        where: { roleId: role.id, resource, action },
      });
      if (!exists) {
        await permRepo.save(
          permRepo.create({ roleId: role.id, resource, action }),
        );
        console.log(`  granted ${roleName}: ${resource}:${action}`);
      }
    }
  }

  console.log('Admin RBAC seed complete.');
  await dataSource.destroy();
}

main().catch((err) => {
  console.error('Seeding admin RBAC failed:', err);
  process.exit(1);
});
