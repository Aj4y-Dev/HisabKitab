/**
 * Shared localStorage persistence for the mock "database" — the stateful
 * per-business datasets (business-dataset.ts) and the dynamically-created
 * workspaces list (handlers.ts's createdBusinesses/createdFamilies). Both
 * modules import the small helpers below rather than duplicating
 * localStorage plumbing; this file has no imports of its own, so there's
 * no circular-dependency risk either direction.
 *
 * Versioned via the key name itself — bumping DB_VERSION after a seed
 * shape change is all "seed only if empty or version changed" requires,
 * since old-version data simply isn't found under the new key and a
 * fresh seed runs as if nothing was ever persisted.
 */
const DB_VERSION = 5;
export const DATASETS_KEY = `hisabkitab-mock-datasets-v${DB_VERSION}`;
export const WORKSPACES_KEY = `hisabkitab-mock-workspaces-v${DB_VERSION}`;
export const FAMILY_DATASETS_KEY = `hisabkitab-mock-family-datasets-v${DB_VERSION}`;
export const BILLING_KEY = `hisabkitab-mock-billing-v${DB_VERSION}`;
export const INVITES_KEY = `hisabkitab-mock-invites-v${DB_VERSION}`;
export const SESSIONS_KEY = `hisabkitab-mock-sessions-v${DB_VERSION}`;
export const NOTIFICATIONS_KEY = `hisabkitab-mock-notifications-v${DB_VERSION}`;
// Admin-panel mock state — versioned on its own counter (not DB_VERSION)
// since it was added well after the tenant datasets above and has no
// shape dependency on them.
export const ADMIN_ACCOUNTS_KEY = "hisabkitab-mock-admin-accounts-v1";
export const ADMIN_AUDIT_KEY = "hisabkitab-mock-admin-audit-v1";
// Businesses/families/subscriptions/payments are generated together from
// one seedAdminBilling() pass (fixtures/admin-billing.ts) and persisted
// as one atomic blob — four separate keys could desync (e.g. a stale
// partial localStorage state from an older dev session) in a way a
// single key can't.
export const ADMIN_BILLING_KEY = "hisabkitab-mock-admin-billing-v1";
export const ADMIN_PLANS_KEY = "hisabkitab-mock-admin-plans-v1";
export const ADMIN_ADMINS_KEY = "hisabkitab-mock-admin-admins-v1";
export const ADMIN_SYSTEM_KEY = "hisabkitab-mock-admin-system-v1";

const ALL_KEYS = [
  DATASETS_KEY,
  WORKSPACES_KEY,
  FAMILY_DATASETS_KEY,
  BILLING_KEY,
  INVITES_KEY,
  SESSIONS_KEY,
  NOTIFICATIONS_KEY,
  ADMIN_ACCOUNTS_KEY,
  ADMIN_AUDIT_KEY,
  ADMIN_BILLING_KEY,
  ADMIN_PLANS_KEY,
  ADMIN_ADMINS_KEY,
  ADMIN_SYSTEM_KEY,
];

export function loadJSON<T>(key: string): T | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

/**
 * Returns a `schedule()` function that debounces writes of `getValue()`
 * to `key` — called from `getDataset()`/every mutating handler, so a
 * burst of reads+writes within one request (or one page's worth of
 * queries) collapses into a single localStorage.setItem.
 */
export function debouncedSave(key: string, getValue: () => unknown, delay = 150) {
  let timer: ReturnType<typeof setTimeout> | null = null;
  return function schedule() {
    if (typeof window === "undefined") return;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      try {
        window.localStorage.setItem(key, JSON.stringify(getValue()));
      } catch {
        // Storage full/unavailable — mutations still work in-memory for this session.
      }
      timer = null;
    }, delay);
  };
}

/** "Reset mock data" in the scenario toolbar — wipes every persisted key and reloads. */
export function resetMockData(): void {
  if (typeof window === "undefined") return;
  for (const key of ALL_KEYS) window.localStorage.removeItem(key);
  window.location.reload();
}
