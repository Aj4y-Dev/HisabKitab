/**
 * Role presets for the Staff invite/edit-permissions UI — one config file,
 * as required by the Phase 6 spec, keyed by the same resource/action names
 * as the mocked permission catalog (`PERMISSION_CATALOG` in
 * src/mocks/handlers.ts; both must stay in sync, matching the "backend
 * catalog" docs/backend-gaps.md gap #3 documents). "Custom" isn't a preset
 * with defaults — it's the fallback when someone starts from an empty grant
 * set and ticks boxes by hand.
 */
export type RolePreset = "Manager" | "Cashier" | "Stock keeper" | "Accountant" | "Custom";

export const ROLE_PRESET_NAMES: RolePreset[] = ["Manager", "Cashier", "Stock keeper", "Accountant", "Custom"];

/** resourceKey -> granted action keys, for a given role preset. */
export type RolePermissionSet = Record<string, string[]>;

export const ROLE_PRESETS: Record<RolePreset, RolePermissionSet> = {
  Manager: {
    products: ["view", "create", "edit"],
    categories: ["view", "create", "edit"],
    stock: ["view", "create"],
    invoices: ["view", "create", "edit", "edit_price", "cancel"],
    khata: ["view", "adjust"],
    purchases: ["view", "create", "edit"],
    customers: ["view", "create", "edit"],
    suppliers: ["view", "create", "edit", "adjust"],
    expenses: ["view", "create", "edit"],
    reports: ["view"],
    staff: ["view"],
    settings: ["view"],
  },
  Cashier: {
    products: ["view"],
    categories: ["view"],
    stock: ["view"],
    invoices: ["view", "create"],
    khata: ["view"],
    purchases: [],
    customers: ["view", "create"],
    suppliers: [],
    expenses: ["view", "create"],
    reports: [],
    staff: [],
    settings: [],
  },
  "Stock keeper": {
    products: ["view", "edit"],
    categories: ["view"],
    stock: ["view", "create"],
    invoices: ["view"],
    khata: [],
    purchases: ["view", "create"],
    customers: [],
    suppliers: ["view"],
    expenses: [],
    reports: [],
    staff: [],
    settings: [],
  },
  Accountant: {
    products: ["view"],
    categories: [],
    stock: ["view"],
    invoices: ["view"],
    khata: ["view", "adjust"],
    purchases: ["view", "edit"],
    customers: ["view"],
    suppliers: ["view", "edit", "adjust"],
    expenses: ["view", "create", "edit"],
    reports: ["view"],
    staff: [],
    settings: [],
  },
  Custom: {
    products: [],
    categories: [],
    stock: [],
    invoices: [],
    khata: [],
    purchases: [],
    customers: [],
    suppliers: [],
    expenses: [],
    reports: [],
    staff: [],
    settings: [],
  },
};

/** Flattens a role's permission set into `{resource, action, granted}` rows for every resource+action in the catalog — the shape the real `Staff.permissions` (Permission[]) expects. */
export function flattenPermissions(
  catalogResources: { key: string; actions: { key: string }[] }[],
  granted: RolePermissionSet,
): { resource: string; action: string; granted: boolean }[] {
  const rows: { resource: string; action: string; granted: boolean }[] = [];
  for (const resource of catalogResources) {
    const grantedActions = new Set(granted[resource.key] ?? []);
    for (const action of resource.actions) {
      rows.push({ resource: resource.key, action: action.key, granted: grantedActions.has(action.key) });
    }
  }
  return rows;
}

/** The inverse of flattenPermissions — used to re-derive a resource->actions map from a staff member's stored Permission[] rows, e.g. to preselect a matrix UI. */
export function unflattenPermissions(rows: { resource: string; action: string; granted: boolean }[]): RolePermissionSet {
  const result: RolePermissionSet = {};
  for (const row of rows) {
    if (!row.granted) continue;
    (result[row.resource] ??= []).push(row.action);
  }
  return result;
}

/** Sensitive actions called out with an explicit warning in the permissions-matrix UI. */
export const SENSITIVE_PERMISSIONS: { resource: string; action: string; warning: string }[] = [
  { resource: "invoices", action: "cancel", warning: "Can cancel issued invoices — reverses stock and khata." },
  { resource: "invoices", action: "edit_price", warning: "Can override line prices at the point of sale." },
  { resource: "khata", action: "adjust", warning: "Can record refunds and manual balance adjustments." },
  { resource: "suppliers", action: "adjust", warning: "Can make manual adjustments to supplier balances." },
];
