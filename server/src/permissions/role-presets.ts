// Server-side role presets for POST .../permissions/reset-to-role-defaults
// (backend-gaps.md #25). Keyed by the same role-name strings
// `CreateStaffDto.role`/`InviteStaffDto.role` accept (free text — no
// enum exists on Staff.role), matching the names the client's own
// `client/src/features/staff/role-presets.ts` already uses.
//
// Trimmed to exactly the real PERMISSION_CATALOG's resources/actions —
// the client's preset file additionally references resources/actions
// that don't exist in the real catalog yet (`expenses`, `settings`,
// `invoices:edit_price`/`invoices:cancel`, `khata:adjust`,
// `suppliers:adjust`). Those are a client/catalog mismatch outside this
// gap's scope (see backend-gaps.md #3); every grant list produced here
// is deliberately limited to resource:action pairs `isKnownPermission`
// actually recognizes.
import { RolePermissionSet } from './permission-catalog';

export const ROLE_PRESETS: Record<string, RolePermissionSet> = {
  Manager: {
    products: ['view', 'create', 'edit'],
    categories: ['view', 'create', 'edit'],
    customers: ['view', 'create', 'edit'],
    suppliers: ['view', 'create', 'edit'],
    invoices: ['view', 'create', 'edit'],
    purchases: ['view', 'create', 'edit'],
    stock: ['view', 'create'],
    khata: ['view', 'create'],
    staff: ['view'],
    reports: ['view'],
  },
  Cashier: {
    products: ['view'],
    categories: ['view'],
    customers: ['view', 'create'],
    suppliers: [],
    invoices: ['view', 'create'],
    purchases: [],
    stock: ['view'],
    khata: ['view'],
    staff: [],
    reports: [],
  },
  'Stock keeper': {
    products: ['view', 'edit'],
    categories: ['view'],
    customers: [],
    suppliers: ['view'],
    invoices: ['view'],
    purchases: ['view', 'create'],
    stock: ['view', 'create'],
    khata: [],
    staff: [],
    reports: [],
  },
  Accountant: {
    products: ['view'],
    categories: [],
    customers: ['view'],
    suppliers: ['view', 'edit'],
    invoices: ['view'],
    purchases: ['view', 'edit'],
    stock: ['view'],
    khata: ['view', 'create'],
    staff: [],
    reports: ['view'],
  },
};

/** Case-insensitive lookup — Staff.role is free text, so "manager" and "Manager" should both resolve. */
export function findRolePreset(role: string | null): RolePermissionSet | null {
  if (!role) return null;
  const normalized = role.trim().toLowerCase();
  const match = Object.entries(ROLE_PRESETS).find(
    ([key]) => key.toLowerCase() === normalized,
  );
  return match ? match[1] : null;
}
