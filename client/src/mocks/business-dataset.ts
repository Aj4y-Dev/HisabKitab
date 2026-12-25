/**
 * Stateful, per-business in-memory "database" backing products, categories,
 * stock, customers, suppliers, purchases, and invoices for the mock API —
 * replaces the default orval-generated mocks for these domains (those just
 * return fresh random faker data per request, which can't support search,
 * filtering, sorting, or persisted mutations). biz-1 (the demo business
 * every route-check test and manual QA session lands in) gets the full
 * realistic dataset; every other business id (including ones freshly
 * created via onboarding during this session) starts empty.
 */
import type { Product } from "@/api/generated/models/product";
import type { Category } from "@/api/generated/models/category";
import type { Customer } from "@/api/generated/models/customer";
import type { Supplier } from "@/api/generated/models/supplier";
import type { KhataEntry } from "@/api/generated/models/khataEntry";
import type { Expense } from "@/api/generated/models/expense";
import type { Staff } from "@/api/generated/models/staff";
import type { AuditLogEntry } from "@/api/manual-types";
import {
  buildCategories,
  buildProducts,
  buildStockTransactions,
  buildCustomers,
  buildSuppliers,
  buildPurchases,
  buildSupplierLedgerEntries,
  applySupplierAggregates,
  buildInvoices,
  buildKhataEntries,
  applyCustomerAggregates,
  buildExpenses,
  buildStaff,
  buildAuditLogEntries,
  type FlatStockTransaction,
  type SeedInvoice,
  type SeedPurchase,
  type SeedSupplierLedgerEntry,
} from "./fixtures/business-seed";
import { DATASETS_KEY, loadJSON, debouncedSave } from "./mock-db";

export interface BusinessDataset {
  products: Product[];
  categories: Category[];
  stockTransactions: FlatStockTransaction[];
  customers: Customer[];
  suppliers: Supplier[];
  purchases: SeedPurchase[];
  supplierLedgerEntries: SeedSupplierLedgerEntry[];
  invoices: SeedInvoice[];
  khataEntries: KhataEntry[];
  expenses: Expense[];
  staff: Staff[];
  auditLogEntries: AuditLogEntry[];
}

const SEEDED_BUSINESS_ID = "biz-1";

const persisted = loadJSON<Record<string, BusinessDataset>>(DATASETS_KEY);
const datasets = new Map<string, BusinessDataset>(persisted ? Object.entries(persisted) : []);
const scheduleSave = debouncedSave(DATASETS_KEY, () => Object.fromEntries(datasets));

function buildSeededDataset(): BusinessDataset {
  const categories = buildCategories();
  const products = buildProducts();
  // Customers/suppliers come right after products, before anything with a
  // random item count (stock transactions, purchases, invoices) — keeps
  // their ids deterministic (seq picks up exactly where buildProducts left
  // off) regardless of how many stock movements happen to get rolled, which
  // route-check.spec.ts relies on for a stable "cust-N" to navigate to.
  const customers = buildCustomers();
  const suppliers = buildSuppliers();
  const stockTransactions = buildStockTransactions(products);
  const purchases = buildPurchases(suppliers, products);
  const supplierLedgerEntries = buildSupplierLedgerEntries(purchases);
  applySupplierAggregates(suppliers, supplierLedgerEntries);
  const invoices = buildInvoices(products, customers);
  const khataEntries = buildKhataEntries(invoices);
  applyCustomerAggregates(customers, invoices, khataEntries);
  const expenses = buildExpenses();
  const staff = buildStaff();
  const auditLogEntries = buildAuditLogEntries(staff, invoices, products, purchases, customers, suppliers, expenses);
  return {
    products,
    categories,
    stockTransactions,
    customers,
    suppliers,
    purchases,
    supplierLedgerEntries,
    invoices,
    khataEntries,
    expenses,
    staff,
    auditLogEntries,
  };
}

function buildEmptyDataset(): BusinessDataset {
  return {
    products: [],
    categories: [],
    stockTransactions: [],
    customers: [],
    suppliers: [],
    purchases: [],
    supplierLedgerEntries: [],
    invoices: [],
    khataEntries: [],
    expenses: [],
    staff: [],
    auditLogEntries: [],
  };
}

/**
 * Lazily creates (once) and returns the dataset for a given business id.
 * Every call (read or write) schedules a debounced persist — simpler and
 * more robust than hunting down every mutating handler to call save()
 * itself, since a handler mutates the object this returns in place.
 */
export function getDataset(businessId: string): BusinessDataset {
  if (!datasets.has(businessId)) {
    datasets.set(
      businessId,
      businessId === SEEDED_BUSINESS_ID ? buildSeededDataset() : buildEmptyDataset(),
    );
  }
  scheduleSave();
  return datasets.get(businessId)!;
}

export function findStaffAcrossBusinesses(staffId: string): Staff | undefined {
  // Ensure the seeded demo business exists even if accessed before any business route.
  if (!datasets.has(SEEDED_BUSINESS_ID)) {
    datasets.set(SEEDED_BUSINESS_ID, buildSeededDataset());
  }
  for (const dataset of datasets.values()) {
    const found = dataset.staff.find((s) => s.id === staffId);
    if (found) {
      scheduleSave();
      return found;
    }
  }
  return undefined;
}

let seq = 1;
export const nextMockId = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${seq++}`;
