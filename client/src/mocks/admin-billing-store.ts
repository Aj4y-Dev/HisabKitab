/**
 * Shared live store for Workspaces/Subscriptions/Payments (Phase 3) —
 * one seedAdminBilling() pass, read by handlers-admin-workspaces.ts,
 * handlers-admin-subscriptions.ts, handlers-admin-payments.ts, and
 * overlaid onto account detail responses by handlers-admin-accounts.ts.
 *
 * `initAdminBillingStore(accounts)` must run once, synchronously, before
 * any getter below is used — handlers-admin-accounts.ts calls it right
 * after seeding its own `accounts` array. This one-directional
 * dependency (accounts → this store, never the reverse) is deliberate:
 * this module never imports handlers-admin-accounts.ts, so there's no
 * import cycle to reason about.
 */
import { loadJSON, debouncedSave, ADMIN_BILLING_KEY } from "./mock-db";
import { seedAdminBilling, type AdminBillingSeed } from "./fixtures/admin-billing";
import type { AdminAccountDetail } from "@/api/admin-types";

let store: AdminBillingSeed | null = null;

function getStore(): AdminBillingSeed {
  if (!store) throw new Error("admin-billing-store accessed before initAdminBillingStore()");
  return store;
}

export const persistAdminBilling = debouncedSave(ADMIN_BILLING_KEY, () => getStore());

export function initAdminBillingStore(accounts: AdminAccountDetail[]): AdminBillingSeed {
  if (!store) {
    store = loadJSON<AdminBillingSeed>(ADMIN_BILLING_KEY) ?? seedAdminBilling(accounts);
    // Every access (read or write) schedules a debounced persist — not
    // just mutating handlers — so a freshly-seeded store survives the
    // *next* full page navigation instead of silently re-randomizing
    // (same convention as business-dataset.ts's getDataset()). Without
    // this, a brand-new seed that's never been mutated yet would vanish
    // on the very next page load.
    persistAdminBilling();
  }
  return store;
}

export function getAdminBusinesses() {
  persistAdminBilling();
  return getStore().businesses;
}
export function getAdminFamilies() {
  persistAdminBilling();
  return getStore().families;
}
export function getAdminSubscriptions() {
  persistAdminBilling();
  return getStore().subscriptions;
}
export function getAdminPayments() {
  persistAdminBilling();
  return getStore().payments;
}
