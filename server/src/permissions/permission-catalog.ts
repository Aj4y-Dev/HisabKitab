// Single source of truth for every resource:action pair PermissionGuard
// can be asked to check (via @RequiresPermission) and for what
// GET /permissions/catalog advertises to the frontend (backend-gaps.md
// #3) — every @RequiresPermission(resource, action) call in the codebase
// must name a pair that exists here.

export interface PermissionCatalogAction {
  key: string;
  label: string;
}

export interface PermissionCatalogResource {
  key: string;
  label: string;
  actions: PermissionCatalogAction[];
}

/** resourceKey -> granted action keys — a role preset's shape, or the inverse-flattened view of a staff member's stored Permission[] rows. */
export type RolePermissionSet = Record<string, string[]>;

const CRUD: PermissionCatalogAction[] = [
  { key: 'view', label: 'View' },
  { key: 'create', label: 'Create' },
  { key: 'edit', label: 'Edit' },
  { key: 'delete', label: 'Delete' },
];

const VIEW_CREATE_EDIT: PermissionCatalogAction[] = [
  { key: 'view', label: 'View' },
  { key: 'create', label: 'Create' },
  { key: 'edit', label: 'Edit' },
];

const VIEW_CREATE: PermissionCatalogAction[] = [
  { key: 'view', label: 'View' },
  { key: 'create', label: 'Create' },
];

const VIEW_ONLY: PermissionCatalogAction[] = [{ key: 'view', label: 'View' }];

export const PERMISSION_CATALOG: PermissionCatalogResource[] = [
  { key: 'products', label: 'Products', actions: CRUD },
  { key: 'categories', label: 'Categories', actions: CRUD },
  { key: 'customers', label: 'Customers', actions: CRUD },
  { key: 'suppliers', label: 'Suppliers', actions: CRUD },
  { key: 'invoices', label: 'Invoices', actions: VIEW_CREATE_EDIT },
  { key: 'purchases', label: 'Purchases', actions: VIEW_CREATE_EDIT },
  { key: 'stock', label: 'Stock', actions: VIEW_CREATE },
  { key: 'khata', label: 'Khata (customer ledger)', actions: VIEW_CREATE },
  { key: 'staff', label: 'Staff', actions: CRUD },
  { key: 'reports', label: 'Reports', actions: VIEW_ONLY },
];

const CATALOG_BY_KEY = new Map(
  PERMISSION_CATALOG.map((resource) => [resource.key, resource]),
);

export function isKnownPermission(resource: string, action: string): boolean {
  return (
    CATALOG_BY_KEY.get(resource)?.actions.some((a) => a.key === action) ?? false
  );
}

/** Every resource -> every one of its action keys — the OWNER's effective permissions. */
export function fullAccessMap(): Record<string, string[]> {
  return Object.fromEntries(
    PERMISSION_CATALOG.map((resource) => [
      resource.key,
      resource.actions.map((a) => a.key),
    ]),
  );
}

/** Every resource:action pair in the catalog, flattened — the full universe a staff member's permission set is defined over. */
export function allCatalogPairs(): Array<{ resource: string; action: string }> {
  return PERMISSION_CATALOG.flatMap((resource) =>
    resource.actions.map((action) => ({
      resource: resource.key,
      action: action.key,
    })),
  );
}
