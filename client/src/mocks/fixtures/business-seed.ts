/**
 * Realistic dataset for a single demo business (biz-1): a Kathmandu
 * kirana/general store. Everything here is pure data generation — no MSW,
 * no request handling (see ../business-dataset.ts for the stateful store
 * these feed, and ../handlers-business.ts for the routes that read/mutate
 * it). Every other business (created fresh via onboarding) starts empty;
 * this is what makes biz-1 the "populated" demo workspace.
 */
import type { Product } from "@/api/generated/models/product";
import type { Category } from "@/api/generated/models/category";
import type { Customer } from "@/api/generated/models/customer";
import type { Supplier } from "@/api/generated/models/supplier";
import type { Purchase } from "@/api/generated/models/purchase";
import type { Invoice } from "@/api/generated/models/invoice";
import type { KhataEntry } from "@/api/generated/models/khataEntry";
import type { Expense } from "@/api/generated/models/expense";
import type { Staff } from "@/api/generated/models/staff";
import type { Permission } from "@/api/generated/models/permission";
import { NEPALI_FULL_NAMES, randomAddress, randomPan, randomPhone, generateUniqueNames, pick } from "./nepali";
import { ROLE_PRESETS } from "@/features/staff/role-presets";
import type { AuditLogEntry } from "@/api/manual-types";

/** Invoice + the mock-only `amountPaid` field — docs/backend-gaps.md gap #19. */
export type SeedInvoice = Invoice & { amountPaid: number };

const BUSINESS_ID = "biz-1";

let seq = 1;
const id = (prefix: string) => `${prefix}-${seq++}`;

function daysAgo(days: number, hour = 10, minute = 0): Date {
  const d = new Date();
  d.setHours(hour, minute, 0, 0);
  d.setDate(d.getDate() - days);
  return d;
}

// ---------------------------------------------------------------------------
// Categories — 6 roots + 3 children = 9, matching the spec's "8 to 10 with
// nesting". Keys are stable so product templates below can reference them.
// ---------------------------------------------------------------------------

export const CATEGORY_IDS = {
  groceries: "cat-groceries",
  grainsPulses: "cat-grains-pulses",
  snacks: "cat-snacks",
  beverages: "cat-beverages",
  household: "cat-household",
  cleaning: "cat-cleaning",
  personalCare: "cat-personal-care",
  stationery: "cat-stationery",
  electronics: "cat-electronics",
} as const;

export function buildCategories(): Category[] {
  return [
    { id: CATEGORY_IDS.groceries, businessId: BUSINESS_ID, name: "Groceries", parentId: null },
    { id: CATEGORY_IDS.grainsPulses, businessId: BUSINESS_ID, name: "Grains & Pulses", parentId: CATEGORY_IDS.groceries },
    { id: CATEGORY_IDS.snacks, businessId: BUSINESS_ID, name: "Snacks & Noodles", parentId: CATEGORY_IDS.groceries },
    { id: CATEGORY_IDS.beverages, businessId: BUSINESS_ID, name: "Beverages", parentId: null },
    { id: CATEGORY_IDS.household, businessId: BUSINESS_ID, name: "Household", parentId: null },
    { id: CATEGORY_IDS.cleaning, businessId: BUSINESS_ID, name: "Cleaning Supplies", parentId: CATEGORY_IDS.household },
    { id: CATEGORY_IDS.personalCare, businessId: BUSINESS_ID, name: "Personal Care", parentId: null },
    { id: CATEGORY_IDS.stationery, businessId: BUSINESS_ID, name: "Stationery", parentId: null },
    { id: CATEGORY_IDS.electronics, businessId: BUSINESS_ID, name: "Electronics", parentId: null },
  ];
}

/** Starter categories suggested on the empty-categories state for a new business. */
export const STARTER_CATEGORY_NAMES = [
  "Groceries",
  "Beverages",
  "Snacks",
  "Personal care",
  "Household",
];

type StockState = "normal" | "low" | "out";

interface ProductTemplate {
  name: string;
  brand: string;
  unit: string;
  categoryId: string;
  purchasePrice: number;
  sellingPrice: number;
  minStock: number;
  stockState: StockState;
}

// 60+ real Nepal-market, non-alcoholic consumer products across every
// category above, with a deliberate spread of normal/low/out-of-stock so
// the low-stock and out-of-stock views have real data to show.
const PRODUCT_TEMPLATES: ProductTemplate[] = [
  // Grains & Pulses
  { name: "Basmati Rice (25kg)", brand: "Himali", unit: "sack", categoryId: CATEGORY_IDS.grainsPulses, purchasePrice: 2800, sellingPrice: 3200, minStock: 5, stockState: "normal" },
  { name: "Mota Chamal Rice (25kg)", brand: "Annapurna", unit: "sack", categoryId: CATEGORY_IDS.grainsPulses, purchasePrice: 2200, sellingPrice: 2550, minStock: 5, stockState: "normal" },
  { name: "Masoor Dal (1kg)", brand: "Priya", unit: "packet", categoryId: CATEGORY_IDS.grainsPulses, purchasePrice: 155, sellingPrice: 180, minStock: 15, stockState: "normal" },
  { name: "Chana Dal (1kg)", brand: "Priya", unit: "packet", categoryId: CATEGORY_IDS.grainsPulses, purchasePrice: 140, sellingPrice: 165, minStock: 15, stockState: "low" },
  { name: "Mustard Oil (5L)", brand: "Priya", unit: "tin", categoryId: CATEGORY_IDS.grainsPulses, purchasePrice: 820, sellingPrice: 950, minStock: 10, stockState: "normal" },
  { name: "Sunflower Oil (2L)", brand: "Fortune", unit: "bottle", categoryId: CATEGORY_IDS.grainsPulses, purchasePrice: 480, sellingPrice: 560, minStock: 10, stockState: "normal" },
  { name: "Tata Salt (1kg)", brand: "Tata", unit: "packet", categoryId: CATEGORY_IDS.grainsPulses, purchasePrice: 22, sellingPrice: 28, minStock: 20, stockState: "normal" },
  { name: "Wheat Flour (10kg)", brand: "Annapurna", unit: "sack", categoryId: CATEGORY_IDS.grainsPulses, purchasePrice: 780, sellingPrice: 880, minStock: 8, stockState: "low" },
  { name: "Sugar (1kg)", brand: "Shree Ram", unit: "packet", categoryId: CATEGORY_IDS.grainsPulses, purchasePrice: 105, sellingPrice: 125, minStock: 20, stockState: "normal" },
  { name: "Tea Leaves (250g)", brand: "Gorkha Tea", unit: "packet", categoryId: CATEGORY_IDS.grainsPulses, purchasePrice: 180, sellingPrice: 220, minStock: 12, stockState: "normal" },
  { name: "Besan / Gram Flour (500g)", brand: "Priya", unit: "packet", categoryId: CATEGORY_IDS.grainsPulses, purchasePrice: 85, sellingPrice: 105, minStock: 10, stockState: "out" },

  // Snacks & Noodles
  { name: "Wai Wai Noodles", brand: "Wai Wai", unit: "packet", categoryId: CATEGORY_IDS.snacks, purchasePrice: 18, sellingPrice: 25, minStock: 40, stockState: "normal" },
  { name: "Wai Wai Xpress (cup)", brand: "Wai Wai", unit: "piece", categoryId: CATEGORY_IDS.snacks, purchasePrice: 30, sellingPrice: 40, minStock: 30, stockState: "normal" },
  { name: "Rara Noodles", brand: "Mayos", unit: "packet", categoryId: CATEGORY_IDS.snacks, purchasePrice: 17, sellingPrice: 24, minStock: 40, stockState: "normal" },
  { name: "Mayos Chow Chow Noodles", brand: "Mayos", unit: "packet", categoryId: CATEGORY_IDS.snacks, purchasePrice: 16, sellingPrice: 22, minStock: 35, stockState: "low" },
  { name: "Ruchee Noodles", brand: "Ruchee", unit: "packet", categoryId: CATEGORY_IDS.snacks, purchasePrice: 15, sellingPrice: 21, minStock: 35, stockState: "normal" },
  { name: "Kurkure Masala Munch", brand: "CG Foods", unit: "packet", categoryId: CATEGORY_IDS.snacks, purchasePrice: 20, sellingPrice: 30, minStock: 25, stockState: "normal" },
  { name: "Bhujia Sev (200g)", brand: "Haldiram's", unit: "packet", categoryId: CATEGORY_IDS.snacks, purchasePrice: 95, sellingPrice: 120, minStock: 15, stockState: "normal" },
  { name: "Parle-G Biscuit", brand: "Parle", unit: "packet", categoryId: CATEGORY_IDS.snacks, purchasePrice: 8, sellingPrice: 10, minStock: 50, stockState: "normal" },
  { name: "Good Day Biscuit", brand: "Britannia", unit: "packet", categoryId: CATEGORY_IDS.snacks, purchasePrice: 18, sellingPrice: 25, minStock: 30, stockState: "normal" },
  { name: "Daalmoth Mix (200g)", brand: "Bhatbhateni", unit: "packet", categoryId: CATEGORY_IDS.snacks, purchasePrice: 70, sellingPrice: 90, minStock: 15, stockState: "out" },
  { name: "Popcorn Masala (100g)", brand: "Act II", unit: "packet", categoryId: CATEGORY_IDS.snacks, purchasePrice: 35, sellingPrice: 50, minStock: 20, stockState: "normal" },

  // Beverages
  { name: "Coca-Cola (1.5L)", brand: "Coca-Cola", unit: "bottle", categoryId: CATEGORY_IDS.beverages, purchasePrice: 85, sellingPrice: 110, minStock: 20, stockState: "normal" },
  { name: "Fanta (1.5L)", brand: "Coca-Cola", unit: "bottle", categoryId: CATEGORY_IDS.beverages, purchasePrice: 85, sellingPrice: 110, minStock: 20, stockState: "normal" },
  { name: "Sprite (1.5L)", brand: "Coca-Cola", unit: "bottle", categoryId: CATEGORY_IDS.beverages, purchasePrice: 85, sellingPrice: 110, minStock: 20, stockState: "low" },
  { name: "Pepsi (1.5L)", brand: "Pepsi", unit: "bottle", categoryId: CATEGORY_IDS.beverages, purchasePrice: 84, sellingPrice: 108, minStock: 20, stockState: "normal" },
  { name: "Mountain Dew (1.5L)", brand: "Pepsi", unit: "bottle", categoryId: CATEGORY_IDS.beverages, purchasePrice: 84, sellingPrice: 108, minStock: 20, stockState: "normal" },
  { name: "Real Juice — Mixed Fruit (1L)", brand: "Real", unit: "carton", categoryId: CATEGORY_IDS.beverages, purchasePrice: 140, sellingPrice: 175, minStock: 15, stockState: "normal" },
  { name: "Frooti Mango Drink (200ml)", brand: "Frooti", unit: "piece", categoryId: CATEGORY_IDS.beverages, purchasePrice: 18, sellingPrice: 25, minStock: 30, stockState: "normal" },
  { name: "Nimbuzz Lemon Drink (250ml)", brand: "Nimbuzz", unit: "bottle", categoryId: CATEGORY_IDS.beverages, purchasePrice: 22, sellingPrice: 30, minStock: 25, stockState: "low" },
  { name: "Nescafe Classic Coffee (50g)", brand: "Nescafe", unit: "jar", categoryId: CATEGORY_IDS.beverages, purchasePrice: 280, sellingPrice: 340, minStock: 10, stockState: "normal" },
  { name: "Dabur Real Tomato Juice (1L)", brand: "Dabur Nepal", unit: "carton", categoryId: CATEGORY_IDS.beverages, purchasePrice: 130, sellingPrice: 160, minStock: 10, stockState: "normal" },
  { name: "Gold Star Mineral Water (1L)", brand: "Gold Star", unit: "bottle", categoryId: CATEGORY_IDS.beverages, purchasePrice: 15, sellingPrice: 20, minStock: 40, stockState: "normal" },
  { name: "Dabur Hajmola (120 tablets)", brand: "Dabur Nepal", unit: "jar", categoryId: CATEGORY_IDS.beverages, purchasePrice: 90, sellingPrice: 115, minStock: 10, stockState: "out" },

  // Cleaning Supplies
  { name: "Surf Excel Detergent (1kg)", brand: "Surf Excel", unit: "packet", categoryId: CATEGORY_IDS.cleaning, purchasePrice: 180, sellingPrice: 210, minStock: 15, stockState: "normal" },
  { name: "Wheel Detergent Powder (1kg)", brand: "Wheel", unit: "packet", categoryId: CATEGORY_IDS.cleaning, purchasePrice: 110, sellingPrice: 135, minStock: 15, stockState: "normal" },
  { name: "Nirma Washing Powder (1kg)", brand: "Nirma", unit: "packet", categoryId: CATEGORY_IDS.cleaning, purchasePrice: 95, sellingPrice: 118, minStock: 15, stockState: "normal" },
  { name: "Harpic Toilet Cleaner (500ml)", brand: "Harpic", unit: "bottle", categoryId: CATEGORY_IDS.cleaning, purchasePrice: 130, sellingPrice: 165, minStock: 12, stockState: "low" },
  { name: "Vim Dishwash Bar", brand: "Vim", unit: "piece", categoryId: CATEGORY_IDS.cleaning, purchasePrice: 15, sellingPrice: 20, minStock: 30, stockState: "normal" },
  { name: "Vim Dishwash Gel (500ml)", brand: "Vim", unit: "bottle", categoryId: CATEGORY_IDS.cleaning, purchasePrice: 105, sellingPrice: 130, minStock: 12, stockState: "normal" },
  { name: "Lizol Floor Cleaner (975ml)", brand: "Lizol", unit: "bottle", categoryId: CATEGORY_IDS.cleaning, purchasePrice: 210, sellingPrice: 260, minStock: 10, stockState: "normal" },
  { name: "Odonil Air Freshener", brand: "Odonil", unit: "piece", categoryId: CATEGORY_IDS.cleaning, purchasePrice: 60, sellingPrice: 80, minStock: 15, stockState: "out" },
  { name: "Good Knight Mosquito Coil", brand: "Good Knight", unit: "packet", categoryId: CATEGORY_IDS.cleaning, purchasePrice: 45, sellingPrice: 60, minStock: 20, stockState: "normal" },

  // Personal Care
  { name: "Dettol Soap", brand: "Dettol", unit: "piece", categoryId: CATEGORY_IDS.personalCare, purchasePrice: 42, sellingPrice: 55, minStock: 25, stockState: "normal" },
  { name: "Lux Soap", brand: "Lux", unit: "piece", categoryId: CATEGORY_IDS.personalCare, purchasePrice: 38, sellingPrice: 50, minStock: 25, stockState: "normal" },
  { name: "Lifebuoy Soap", brand: "Lifebuoy", unit: "piece", categoryId: CATEGORY_IDS.personalCare, purchasePrice: 35, sellingPrice: 45, minStock: 25, stockState: "normal" },
  { name: "Dove Soap", brand: "Dove", unit: "piece", categoryId: CATEGORY_IDS.personalCare, purchasePrice: 55, sellingPrice: 70, minStock: 20, stockState: "low" },
  { name: "Dettol Antiseptic Liquid (125ml)", brand: "Dettol", unit: "bottle", categoryId: CATEGORY_IDS.personalCare, purchasePrice: 95, sellingPrice: 120, minStock: 15, stockState: "normal" },
  { name: "Colgate Toothpaste (100g)", brand: "Colgate", unit: "piece", categoryId: CATEGORY_IDS.personalCare, purchasePrice: 95, sellingPrice: 120, minStock: 20, stockState: "normal" },
  { name: "Pepsodent Toothpaste (150g)", brand: "Pepsodent", unit: "piece", categoryId: CATEGORY_IDS.personalCare, purchasePrice: 105, sellingPrice: 130, minStock: 20, stockState: "normal" },
  { name: "Colgate Toothbrush", brand: "Colgate", unit: "piece", categoryId: CATEGORY_IDS.personalCare, purchasePrice: 25, sellingPrice: 35, minStock: 25, stockState: "normal" },
  { name: "Sunsilk Shampoo (180ml)", brand: "Sunsilk", unit: "bottle", categoryId: CATEGORY_IDS.personalCare, purchasePrice: 150, sellingPrice: 185, minStock: 15, stockState: "normal" },
  { name: "Head & Shoulders Shampoo (180ml)", brand: "Head & Shoulders", unit: "bottle", categoryId: CATEGORY_IDS.personalCare, purchasePrice: 210, sellingPrice: 260, minStock: 12, stockState: "low" },
  { name: "Clinic Plus Shampoo (175ml)", brand: "Clinic Plus", unit: "bottle", categoryId: CATEGORY_IDS.personalCare, purchasePrice: 140, sellingPrice: 175, minStock: 15, stockState: "normal" },
  { name: "Nivea Body Lotion (200ml)", brand: "Nivea", unit: "bottle", categoryId: CATEGORY_IDS.personalCare, purchasePrice: 320, sellingPrice: 390, minStock: 8, stockState: "normal" },
  { name: "Vaseline Petroleum Jelly (100ml)", brand: "Vaseline", unit: "jar", categoryId: CATEGORY_IDS.personalCare, purchasePrice: 110, sellingPrice: 140, minStock: 10, stockState: "out" },
  { name: "Gillette Razor", brand: "Gillette", unit: "piece", categoryId: CATEGORY_IDS.personalCare, purchasePrice: 45, sellingPrice: 60, minStock: 15, stockState: "normal" },

  // Stationery
  { name: "Classmate Notebook (200pg)", brand: "Classmate", unit: "piece", categoryId: CATEGORY_IDS.stationery, purchasePrice: 35, sellingPrice: 50, minStock: 30, stockState: "normal" },
  { name: "Natraj Pencil (box of 10)", brand: "Natraj", unit: "box", categoryId: CATEGORY_IDS.stationery, purchasePrice: 30, sellingPrice: 45, minStock: 20, stockState: "normal" },
  { name: "Cello Ball Pen (blue)", brand: "Cello", unit: "piece", categoryId: CATEGORY_IDS.stationery, purchasePrice: 8, sellingPrice: 12, minStock: 50, stockState: "normal" },
  { name: "Camlin Geometry Box", brand: "Camlin", unit: "piece", categoryId: CATEGORY_IDS.stationery, purchasePrice: 85, sellingPrice: 115, minStock: 10, stockState: "low" },
  { name: "A4 Paper Ream (500 sheets)", brand: "JK", unit: "ream", categoryId: CATEGORY_IDS.stationery, purchasePrice: 520, sellingPrice: 600, minStock: 8, stockState: "normal" },
  { name: "Fevicol Glue Stick", brand: "Fevicol", unit: "piece", categoryId: CATEGORY_IDS.stationery, purchasePrice: 20, sellingPrice: 30, minStock: 20, stockState: "normal" },

  // Electronics
  { name: "Eveready Torch Light", brand: "Eveready", unit: "piece", categoryId: CATEGORY_IDS.electronics, purchasePrice: 180, sellingPrice: 230, minStock: 10, stockState: "normal" },
  { name: "Eveready AA Batteries (pack of 4)", brand: "Eveready", unit: "packet", categoryId: CATEGORY_IDS.electronics, purchasePrice: 90, sellingPrice: 120, minStock: 20, stockState: "normal" },
  { name: "Philips LED Bulb (9W)", brand: "Philips", unit: "piece", categoryId: CATEGORY_IDS.electronics, purchasePrice: 140, sellingPrice: 180, minStock: 15, stockState: "normal" },
  { name: "Havells Extension Board", brand: "Havells", unit: "piece", categoryId: CATEGORY_IDS.electronics, purchasePrice: 420, sellingPrice: 520, minStock: 6, stockState: "low" },
  { name: "Anchor Switch Socket", brand: "Anchor", unit: "piece", categoryId: CATEGORY_IDS.electronics, purchasePrice: 65, sellingPrice: 85, minStock: 15, stockState: "normal" },

  // Household (generic / root category)
  { name: "Steel Lunch Box", brand: "Milton", unit: "piece", categoryId: CATEGORY_IDS.household, purchasePrice: 280, sellingPrice: 350, minStock: 8, stockState: "normal" },
  { name: "Plastic Water Jug (5L)", brand: "Cello", unit: "piece", categoryId: CATEGORY_IDS.household, purchasePrice: 220, sellingPrice: 280, minStock: 8, stockState: "normal" },
  { name: "Aluminium Foil Roll (10m)", brand: "Hindalco", unit: "roll", categoryId: CATEGORY_IDS.household, purchasePrice: 150, sellingPrice: 190, minStock: 10, stockState: "normal" },
];

function resolveStock(minStock: number, state: StockState): number {
  if (state === "out") return 0;
  if (state === "low") return Math.max(1, Math.floor(minStock * (0.3 + Math.random() * 0.6)));
  return Math.floor(minStock * (2.5 + Math.random() * 4));
}

export function buildProducts(): Product[] {
  return PRODUCT_TEMPLATES.map((t, i) => {
    const currentStock = resolveStock(t.minStock, t.stockState);
    return {
      id: id("prod"),
      businessId: BUSINESS_ID,
      categoryId: t.categoryId,
      category: null,
      name: t.name,
      sku: `SKU-${String(i + 1).padStart(4, "0")}`,
      barcode: `89${String(100000000 + i * 37).padStart(10, "0")}`,
      brand: t.brand,
      unit: t.unit,
      purchasePrice: t.purchasePrice,
      sellingPrice: t.sellingPrice,
      taxRate: 13,
      description: "",
      images: [],
      currentStock,
      minStock: t.minStock,
      status: "ACTIVE",
      createdAt: daysAgo(60 + Math.floor(Math.random() * 30)).toISOString(),
    };
  });
}

// ---------------------------------------------------------------------------
// Stock transactions — a per-product running ledger over the last 60 days
// that ends exactly at the product's current stock, so the numbers are
// internally consistent (not just independently randomized).
// ---------------------------------------------------------------------------

export interface FlatStockTransaction {
  id: string;
  businessId: string;
  productId: string;
  productName: string;
  type: "STOCK_IN" | "STOCK_OUT" | "SALE" | "RETURN" | "ADJUSTMENT";
  quantity: number; // signed: negative = stock decreased
  prevStock: number;
  newStock: number;
  reason: string;
  reference: string | null;
  performedBy: string;
  createdAt: string;
}

const STOCK_IN_REASONS = ["Opening stock", "Restock from supplier", "Purchase without bill", "Return from customer", "Found in count"];
const STOCK_OUT_REASONS = ["Damaged", "Expired", "Lost", "Used internally", "Sample / gift", "Return to supplier"];

export function buildStockTransactions(products: Product[]): FlatStockTransaction[] {
  const transactions: FlatStockTransaction[] = [];
  const performer = NEPALI_FULL_NAMES[0];

  for (const product of products) {
    // Walk backward from today's currentStock to day 60, inserting
    // plausible movements, then the array (per product) is reversed so
    // createdAt ends up ascending — the opening stock-in lands 60 days
    // ago and the running total lands on currentStock today.
    let runningStock = product.currentStock;
    const events: Omit<FlatStockTransaction, "id" | "businessId" | "productId" | "productName">[] = [];

    const movementCount = 3 + Math.floor(Math.random() * 4); // 3-6 restocks/sales per product
    for (let i = 0; i < movementCount; i++) {
      const dayOffset = Math.floor((movementCount - i) * (55 / movementCount));
      const roll = i > 0 ? Math.random() : 1; // first event (oldest) always a restock
      const hour = 9 + Math.floor(Math.random() * 9);

      if (roll < 0.55 && runningStock > 0) {
        // Sale — reduced stock on the way to today's figure.
        const qty = Math.min(runningStock, 1 + Math.floor(Math.random() * 6));
        const prevStock = runningStock + qty;
        events.push({
          type: "SALE",
          quantity: -qty,
          prevStock,
          newStock: runningStock,
          reason: "Invoice sale",
          reference: null,
          performedBy: performer,
          createdAt: daysAgo(dayOffset, hour).toISOString(),
        });
        runningStock = prevStock;
      } else if (roll < 0.7 && runningStock > 0) {
        // Stock-out — damaged/expired/lost, same direction as a sale.
        const qty = Math.min(runningStock, 1 + Math.floor(Math.random() * 3));
        const prevStock = runningStock + qty;
        events.push({
          type: "STOCK_OUT",
          quantity: -qty,
          prevStock,
          newStock: runningStock,
          reason: pick(STOCK_OUT_REASONS),
          reference: null,
          performedBy: performer,
          createdAt: daysAgo(dayOffset, hour).toISOString(),
        });
        runningStock = prevStock;
      } else if (runningStock > 0) {
        const qty = 5 + Math.floor(Math.random() * 20);
        const prevStock = Math.max(0, runningStock - qty);
        // Clamped at the floor, the actual delta can be less than the
        // rolled `qty` (e.g. runningStock already 0 clamps prevStock to 0
        // too) — quantity must reflect prevStock->newStock exactly, or the
        // row reads as "+20" next to a "0 -> 0" change.
        events.push({
          type: "STOCK_IN",
          quantity: runningStock - prevStock,
          prevStock,
          newStock: runningStock,
          reason: pick(STOCK_IN_REASONS),
          reference: null,
          performedBy: performer,
          createdAt: daysAgo(dayOffset, hour).toISOString(),
        });
        runningStock = prevStock;
      }
    }
    // Opening stock — whatever's left to explain, 60 days ago.
    events.push({
      type: "STOCK_IN",
      quantity: runningStock,
      prevStock: 0,
      newStock: runningStock,
      reason: "Opening stock",
      reference: null,
      performedBy: performer,
      createdAt: daysAgo(60).toISOString(),
    });

    events.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    for (const e of events) {
      transactions.push({
        id: id("sxn"),
        businessId: product.businessId,
        productId: product.id,
        productName: product.name,
        ...e,
      });
    }
  }

  // Sprinkle a handful of explicit adjustments so the "adjustment" filter
  // and type icon have real examples too.
  for (let i = 0; i < 12; i++) {
    const product = pick(products);
    const delta = Math.random() < 0.5 ? 1 : -1;
    const prevStock = product.currentStock;
    const newStock = Math.max(0, prevStock + delta * (1 + Math.floor(Math.random() * 3)));
    transactions.push({
      id: id("sxn"),
      businessId: product.businessId,
      productId: product.id,
      productName: product.name,
      type: "ADJUSTMENT",
      quantity: newStock - prevStock,
      prevStock,
      newStock,
      reason: "Stock count correction",
      reference: null,
      performedBy: performer,
      createdAt: daysAgo(Math.floor(Math.random() * 55)).toISOString(),
    });
  }

  // A handful of customer returns too, so that filter has real examples.
  for (let i = 0; i < 8; i++) {
    const product = pick(products);
    const qty = 1 + Math.floor(Math.random() * 3);
    const prevStock = product.currentStock;
    const newStock = prevStock + qty;
    transactions.push({
      id: id("sxn"),
      businessId: product.businessId,
      productId: product.id,
      productName: product.name,
      type: "RETURN",
      quantity: qty,
      prevStock,
      newStock,
      reason: "Return from customer",
      reference: null,
      performedBy: performer,
      createdAt: daysAgo(Math.floor(Math.random() * 55)).toISOString(),
    });
  }

  transactions.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return transactions;
}

// ---------------------------------------------------------------------------
// Customers & suppliers
// ---------------------------------------------------------------------------

/**
 * 42 customers with zero stats — buildInvoices/buildKhataEntries populate
 * real purchase/credit/payment history against them afterward, then
 * applyCustomerAggregates() derives totalPurchases/totalCredit/
 * totalPayments/outstanding from that actual history (never independently
 * randomized), so the customer list and each customer's khata ledger are
 * always consistent with the invoices that produced them.
 */
export function buildCustomers(count = 42): Customer[] {
  const names = generateUniqueNames(count);
  const usedPhones = new Set<string>();
  function uniquePhone(): string {
    let phone = randomPhone();
    while (usedPhones.has(phone)) phone = randomPhone();
    usedPhones.add(phone);
    return phone;
  }

  return names.map((name, i) => ({
    id: id("cust"),
    businessId: BUSINESS_ID,
    name,
    phone: uniquePhone(),
    email: Math.random() < 0.55 ? `${name.toLowerCase().replace(/\s+/g, ".")}@example.com` : "",
    address: randomAddress(),
    pan: Math.random() < 0.25 ? randomPan() : "",
    notes: "",
    totalPurchases: 0,
    totalCredit: 0,
    totalPayments: 0,
    outstanding: 0,
    createdAt: daysAgo(100 + i * 2).toISOString(),
  }));
}

const SUPPLIER_NAMES = [
  "Himalayan Distributors Pvt. Ltd.",
  "Everest FMCG Suppliers",
  "Kathmandu Wholesale Traders",
  "Annapurna Distribution House",
  "Pokhara Valley Suppliers",
  "Gorkha Trading Company",
  "Bagmati Wholesale Mart",
  "Sagarmatha Enterprises",
  "Lumbini Agro Distributors",
  "Narayani Consumer Goods",
  "Koshi FMCG Pvt. Ltd.",
  "Chitwan Traders Association",
  "Dharan Wholesale Depot",
  "Birgunj Import House",
  "Butwal Distribution Network",
];

/**
 * 15 suppliers with zero stats — buildPurchases/buildSupplierLedgerEntries
 * populate real purchase/payment history against them afterward, then
 * applySupplierAggregates() derives `outstanding` from that actual ledger
 * (never independently randomized), matching the same pattern as customers.
 */
export function buildSuppliers(): Supplier[] {
  const usedPhones = new Set<string>();
  function uniquePhone(): string {
    let phone = randomPhone();
    while (usedPhones.has(phone)) phone = randomPhone();
    usedPhones.add(phone);
    return phone;
  }
  return SUPPLIER_NAMES.map((name, i) => ({
    id: id("supp"),
    businessId: BUSINESS_ID,
    name,
    company: name,
    phone: uniquePhone(),
    email: Math.random() < 0.6 ? `${name.toLowerCase().replace(/[^a-z0-9]+/g, ".").replace(/^\.|\.$/g, "")}@example.com` : "",
    address: randomAddress(),
    pan: randomPan(),
    outstanding: 0,
    // Last two suppliers inactive — gives the active/inactive filter real examples.
    status: i >= SUPPLIER_NAMES.length - 2 ? "INACTIVE" : "ACTIVE",
  }));
}

/** Purchase + the mock-only `purchaseNumber` field — docs/backend-gaps.md gap #4's note (no human-readable purchase number on the real entity) carried forward as its own display-number gap. */
export type SeedPurchase = Purchase & { purchaseNumber: string };

// ---------------------------------------------------------------------------
// Purchases — 120+ over the same 90-day window as invoices, consistent with
// product purchasePrice (unit cost) and feeding the supplier ledger below.
// ---------------------------------------------------------------------------

export function buildPurchases(suppliers: Supplier[], products: Product[]): SeedPurchase[] {
  const activeSuppliers = suppliers.filter((s) => s.status === "ACTIVE");
  const purchases: SeedPurchase[] = [];
  let purchaseSeq = 1;

  for (let dayOffset = 89; dayOffset >= 0; dayOffset--) {
    // ~85% of days get 1-2 purchases — averages out to 130-150 total
    // across 90 days, comfortably over the 120+ target.
    if (Math.random() < 0.15) continue;
    const count = 1 + Math.floor(Math.random() * 2);

    for (let n = 0; n < count; n++) {
      const supplier = pick(activeSuppliers);
      const lineCount = 1 + Math.floor(Math.random() * 4);
      const items = Array.from({ length: lineCount }, () => {
        const product = pick(products);
        const quantity = 5 + Math.floor(Math.random() * 25);
        // Usually matches the product's current purchasePrice; occasionally
        // (~12%) a noticeably higher cost, so the new-purchase form's "unit
        // cost much higher than last cost" warning has real cases to catch
        // against this same history.
        const unitCost =
          Math.random() < 0.12
            ? Math.round(product.purchasePrice * (1.25 + Math.random() * 0.35) * 100) / 100
            : product.purchasePrice;
        return {
          id: id("pitem"),
          purchaseId: "",
          productId: product.id,
          product,
          quantity,
          unitCost,
          lineTotal: Math.round(quantity * unitCost * 100) / 100,
        };
      });
      const subtotal = items.reduce((s, it) => s + it.lineTotal, 0);
      const tax = Math.round(subtotal * 0.13 * 100) / 100;
      const total = Math.round((subtotal + tax) * 100) / 100;

      const roll = Math.random();
      // Mostly received; a handful still on order, a few cancelled (always
      // while still on order — a received-then-cancelled purchase needs a
      // live reversal, not a seeded one, so it's left to the handler).
      const status: SeedPurchase["status"] = roll < 0.82 ? "RECEIVED" : roll < 0.93 ? "ORDERED" : "CANCELLED";

      let paymentStatus: SeedPurchase["paymentStatus"];
      let amountPaid: number;
      if (status !== "RECEIVED") {
        // No liability until the goods actually arrive.
        paymentStatus = "UNPAID";
        amountPaid = 0;
      } else {
        const payRoll = Math.random();
        if (payRoll < 0.25) {
          paymentStatus = "UNPAID";
          amountPaid = 0;
        } else if (payRoll < 0.5) {
          paymentStatus = "PARTIAL";
          amountPaid = Math.round(total * (0.2 + Math.random() * 0.6) * 100) / 100;
        } else {
          paymentStatus = "PAID";
          amountPaid = total;
        }
      }

      const purchaseId = id("purch");
      const hour = 9 + Math.floor(Math.random() * 8);
      const createdAt = daysAgo(dayOffset, hour).toISOString();
      purchases.push({
        id: purchaseId,
        businessId: BUSINESS_ID,
        supplierId: supplier.id,
        supplier,
        purchaseNumber: `PUR-${String(purchaseSeq++).padStart(5, "0")}`,
        purchaseDate: createdAt,
        subtotal,
        tax,
        discount: 0,
        total,
        paymentStatus,
        amountPaid,
        status,
        items: items.map((it) => ({ ...it, purchaseId })),
        createdAt,
      });
    }
  }

  purchases.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return purchases;
}

/**
 * Derives every supplier's ledger from their RECEIVED purchases — a
 * "purchase" debit entry at receipt time for the full total, then a
 * "payment" credit entry shortly after for whatever portion of `amountPaid`
 * is already settled (PARTIAL/PAID only). Chronological per supplier so
 * `runningBalance` is real, matching the customer khata ledger's pattern —
 * docs/backend-gaps.md gap #4.
 */
export interface SeedSupplierLedgerEntry {
  id: string;
  businessId: string;
  supplierId: string;
  date: string;
  type: "purchase" | "payment" | "adjustment";
  reference: string;
  debit: number;
  credit: number;
  runningBalance: number;
}

export function buildSupplierLedgerEntries(purchases: SeedPurchase[]): SeedSupplierLedgerEntry[] {
  const entries: SeedSupplierLedgerEntry[] = [];
  const received = purchases
    .filter((p) => p.status === "RECEIVED")
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

  const runningBalance = new Map<string, number>();
  for (const p of received) {
    const balanceBefore = runningBalance.get(p.supplierId) ?? 0;
    const balanceAfterPurchase = Math.round((balanceBefore + p.total) * 100) / 100;
    entries.push({
      id: id("supledger"),
      businessId: BUSINESS_ID,
      supplierId: p.supplierId,
      date: p.createdAt,
      type: "purchase",
      reference: p.purchaseNumber,
      debit: p.total,
      credit: 0,
      runningBalance: balanceAfterPurchase,
    });
    runningBalance.set(p.supplierId, balanceAfterPurchase);

    if (p.amountPaid > 0) {
      const balanceBeforePayment = runningBalance.get(p.supplierId)!;
      const balanceAfterPayment = Math.round((balanceBeforePayment - p.amountPaid) * 100) / 100;
      const paidAt = new Date(new Date(p.createdAt).getTime() + (1 + Math.random() * 5) * 86_400_000);
      entries.push({
        id: id("supledger"),
        businessId: BUSINESS_ID,
        supplierId: p.supplierId,
        date: paidAt.toISOString(),
        type: "payment",
        reference: `Payment — ${p.purchaseNumber}`,
        debit: 0,
        credit: p.amountPaid,
        runningBalance: balanceAfterPayment,
      });
      runningBalance.set(p.supplierId, balanceAfterPayment);
    }
  }

  entries.sort((a, b) => a.date.localeCompare(b.date));
  return entries;
}

/** Recomputes every supplier's `outstanding` from their actual ledger — mirrors applyCustomerAggregates. */
export function applySupplierAggregates(suppliers: Supplier[], ledgerEntries: SeedSupplierLedgerEntry[]): void {
  for (const supplier of suppliers) {
    const ownEntries = ledgerEntries.filter((e) => e.supplierId === supplier.id);
    const lastEntry = ownEntries[ownEntries.length - 1];
    supplier.outstanding = lastEntry ? Math.max(0, lastEntry.runningBalance) : 0;
  }
}

// ---------------------------------------------------------------------------
// Invoices — 60 days, Friday/Saturday-heavy (Nepal's weekend is Saturday;
// Friday is the pre-weekend bump), feeding the dashboard's sales trend,
// recent invoices, and top-products widgets.
// ---------------------------------------------------------------------------

/** Weighted pick — cash dominates a kirana store's day-to-day sales. */
function pickPaymentMethod(): Invoice["paymentMethod"] {
  const roll = Math.random();
  if (roll < 0.55) return "CASH";
  if (roll < 0.67) return "CREDIT";
  if (roll < 0.82) return "ESEWA";
  if (roll < 0.92) return "KHALTI";
  if (roll < 0.97) return "BANK_TRANSFER";
  return "CARD";
}

/**
 * 90 days, Friday/Saturday-heavy (Nepal's weekend is Saturday; Friday is
 * the pre-weekend bump), 300+ invoices — feeds the dashboard's sales
 * trend/recent-invoices/top-products widgets directly (it reads
 * dataset.invoices, nothing recomputed independently — docs/backend-gaps.md
 * gap #13), the invoices list/detail pages, and (via buildKhataEntries
 * below) every customer's khata ledger and outstanding balance.
 */
export function buildInvoices(products: Product[], customers: Customer[]): SeedInvoice[] {
  const invoices: SeedInvoice[] = [];
  let invoiceSeq = 1;

  for (let dayOffset = 89; dayOffset >= 0; dayOffset--) {
    const date = daysAgo(dayOffset);
    const weekday = date.getDay(); // 0=Sun ... 5=Fri, 6=Sat
    const isWeekendPeak = weekday === 5 || weekday === 6;
    const baseCount = 3 + Math.floor(Math.random() * 4);
    const count = Math.round(baseCount * (isWeekendPeak ? 1.5 : 1));

    for (let n = 0; n < count; n++) {
      const lineCount = 1 + Math.floor(Math.random() * 4);
      const items = Array.from({ length: lineCount }, () => {
        const product = pick(products);
        const quantity = 1 + Math.floor(Math.random() * 5);
        const unitPrice = product.sellingPrice;
        const lineTotal = Math.round(quantity * unitPrice * 100) / 100;
        return {
          id: id("iitem"),
          invoiceId: "",
          productId: product.id,
          product,
          quantity,
          unitPrice,
          discount: 0,
          tax: Math.round(lineTotal * 0.13 * 100) / 100,
          lineTotal,
        };
      });
      const subtotal = items.reduce((s, it) => s + it.lineTotal, 0);
      const taxAmount = items.reduce((s, it) => s + it.tax, 0);
      const total = Math.round((subtotal + taxAmount) * 100) / 100;

      const isDraft = dayOffset === 0 && n % 11 === 0;
      const isCancelled = !isDraft && Math.random() < 0.03;
      const paymentMethod = pickPaymentMethod();
      const isCredit = paymentMethod === "CREDIT";
      // Credit sales require a customer (can't extend khata credit to a
      // walk-in); other methods usually do too, but ~45% stay anonymous.
      const customer = isCredit ? pick(customers) : Math.random() < 0.55 ? pick(customers) : null;

      let status: Invoice["status"];
      let amountPaid: number;
      if (isDraft) {
        status = "DRAFT";
        amountPaid = 0;
      } else if (isCancelled) {
        status = "CANCELLED";
        amountPaid = 0;
      } else if (isCredit) {
        const roll = Math.random();
        if (roll < 0.3) {
          status = "ISSUED";
          amountPaid = 0;
        } else if (roll < 0.55) {
          status = "PARTIALLY_PAID";
          amountPaid = Math.round(total * (0.1 + Math.random() * 0.8) * 100) / 100;
        } else {
          status = "PAID";
          amountPaid = total;
        }
      } else {
        status = "PAID";
        amountPaid = total;
      }

      const invoiceId = id("inv");
      const hour = 9 + Math.floor(Math.random() * 10);

      invoices.push({
        id: invoiceId,
        businessId: BUSINESS_ID,
        customerId: customer?.id ?? null,
        customer,
        invoiceNumber: `INV-${String(invoiceSeq++).padStart(5, "0")}`,
        subtotal,
        taxAmount,
        discount: 0,
        total,
        paymentMethod,
        status,
        notes: "",
        createdBy: NEPALI_FULL_NAMES[0],
        items: items.map((it) => ({ ...it, invoiceId })),
        createdAt: daysAgo(dayOffset, hour, Math.floor(Math.random() * 60)).toISOString(),
        amountPaid,
      });
    }
  }

  invoices.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return invoices;
}

/**
 * Derives every customer's khata ledger from their credit invoices — a
 * CREDIT_SALE entry at issue time for the full total, then a PAYMENT entry
 * shortly after for whatever portion of `amountPaid` is already settled
 * (PARTIALLY_PAID/PAID invoices only). Processed in chronological order per
 * customer so `balanceAfter` is a real running balance, never recomputed
 * independently of the entries that produced it.
 */
export function buildKhataEntries(invoices: SeedInvoice[]): KhataEntry[] {
  const entries: KhataEntry[] = [];
  const creditInvoices = invoices
    .filter((inv) => inv.paymentMethod === "CREDIT" && inv.status !== "DRAFT" && inv.status !== "CANCELLED" && inv.customerId)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

  const runningBalance = new Map<string, number>();
  for (const inv of creditInvoices) {
    const customerId = inv.customerId!;
    const balanceBefore = runningBalance.get(customerId) ?? 0;
    const balanceAfterSale = Math.round((balanceBefore + inv.total) * 100) / 100;
    entries.push({
      id: id("khata"),
      businessId: BUSINESS_ID,
      customerId,
      type: "CREDIT_SALE",
      amount: inv.total,
      balanceAfter: balanceAfterSale,
      referenceId: inv.id,
      notes: `Credit sale — ${inv.invoiceNumber}`,
      createdAt: inv.createdAt,
    });
    runningBalance.set(customerId, balanceAfterSale);

    if (inv.amountPaid > 0) {
      const balanceBeforePayment = runningBalance.get(customerId)!;
      const balanceAfterPayment = Math.round((balanceBeforePayment - inv.amountPaid) * 100) / 100;
      const paidAt = new Date(new Date(inv.createdAt).getTime() + (1 + Math.random() * 5) * 86_400_000);
      entries.push({
        id: id("khata"),
        businessId: BUSINESS_ID,
        customerId,
        type: "PAYMENT",
        amount: -inv.amountPaid,
        balanceAfter: balanceAfterPayment,
        referenceId: inv.id,
        notes: `Payment received — ${inv.invoiceNumber}`,
        createdAt: paidAt.toISOString(),
      });
      runningBalance.set(customerId, balanceAfterPayment);
    }
  }

  entries.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  return entries;
}

/**
 * Recomputes every customer's totalPurchases/totalCredit/totalPayments/
 * outstanding from the actual invoices + khata entries just built, rather
 * than trusting independently-randomized stats — mutates in place since
 * callers already hold references to these Customer objects from
 * buildCustomers().
 */
export function applyCustomerAggregates(customers: Customer[], invoices: SeedInvoice[], khataEntries: KhataEntry[]): void {
  for (const customer of customers) {
    const ownInvoices = invoices.filter((inv) => inv.customerId === customer.id && inv.status !== "CANCELLED" && inv.status !== "DRAFT");
    const ownEntries = khataEntries.filter((e) => e.customerId === customer.id);

    customer.totalPurchases = Math.round(ownInvoices.reduce((s, inv) => s + inv.total, 0) * 100) / 100;
    customer.totalCredit = Math.round(
      ownEntries.filter((e) => e.type === "CREDIT_SALE").reduce((s, e) => s + e.amount, 0) * 100,
    ) / 100;
    customer.totalPayments = Math.round(
      ownEntries
        .filter((e) => e.type === "PAYMENT" || e.type === "REFUND")
        .reduce((s, e) => s + Math.abs(e.amount), 0) * 100,
    ) / 100;
    const lastEntry = ownEntries[ownEntries.length - 1];
    customer.outstanding = lastEntry ? Math.max(0, lastEntry.balanceAfter) : 0;
  }
}

// ---------------------------------------------------------------------------
// Expenses — 200+ over the same 90-day window, realistic per-category
// amounts for a small Nepali kirana/general store.
// ---------------------------------------------------------------------------

const EXPENSE_RANGES: Record<string, [number, number]> = {
  "Rent": [15000, 30000],
  "Electricity (NEA)": [2000, 6000],
  "Water": [500, 1500],
  "Internet": [1200, 2500],
  "Staff Salary": [15000, 35000],
  "Transport": [200, 1500],
  "Packaging": [100, 800],
  "Repairs": [500, 5000],
  "Tea and Snacks": [50, 300],
  "Other": [100, 2000],
};

function randomInRange([min, max]: [number, number]): number {
  return Math.round((min + Math.random() * (max - min)) * 100) / 100;
}

export function buildExpenses(): Expense[] {
  const expenses: Expense[] = [];
  const spender = NEPALI_FULL_NAMES[0];

  // Monthly fixed-ish costs land near the start of each of the last 3
  // ~30-day periods.
  for (const monthOffset of [89, 59, 29]) {
    for (const category of ["Rent", "Electricity (NEA)", "Water", "Internet"]) {
      expenses.push({
        id: id("exp"),
        businessId: BUSINESS_ID,
        category,
        amount: randomInRange(EXPENSE_RANGES[category]),
        date: daysAgo(monthOffset - Math.floor(Math.random() * 3)).toISOString(),
        description: `${category} — monthly`,
        attachmentUrl: "",
        createdBy: spender,
      });
    }
    // 4 salary disbursements per month (a small staff).
    for (let i = 0; i < 4; i++) {
      expenses.push({
        id: id("exp"),
        businessId: BUSINESS_ID,
        category: "Staff Salary",
        amount: randomInRange(EXPENSE_RANGES["Staff Salary"]),
        date: daysAgo(monthOffset - Math.floor(Math.random() * 25)).toISOString(),
        description: "Staff salary disbursement",
        attachmentUrl: "",
        createdBy: spender,
      });
    }
  }

  // Frequent, day-rolled categories.
  const DAILY_ROLLS: { category: string; chance: number; desc: string }[] = [
    { category: "Tea and Snacks", chance: 0.9, desc: "Tea/snacks for staff and visiting suppliers" },
    { category: "Transport", chance: 0.5, desc: "Local delivery / pickup transport" },
    { category: "Packaging", chance: 0.45, desc: "Bags and packaging material" },
    { category: "Repairs", chance: 0.12, desc: "Shop fixture/equipment repair" },
    { category: "Other", chance: 0.25, desc: "Miscellaneous shop expense" },
  ];
  for (let dayOffset = 89; dayOffset >= 0; dayOffset--) {
    for (const roll of DAILY_ROLLS) {
      if (Math.random() < roll.chance) {
        expenses.push({
          id: id("exp"),
          businessId: BUSINESS_ID,
          category: roll.category,
          amount: randomInRange(EXPENSE_RANGES[roll.category]),
          date: daysAgo(dayOffset, 9 + Math.floor(Math.random() * 10)).toISOString(),
          description: roll.desc,
          attachmentUrl: "",
          createdBy: spender,
        });
      }
    }
  }

  expenses.sort((a, b) => b.date.localeCompare(a.date));
  return expenses;
}

// ---------------------------------------------------------------------------
// Staff — 6 members with different roles/permissions, plus an explicit
// "Owner" row (the account itself, not a removable/editable staff member).
// Permissions are flattened from role-presets.ts so the matrix UI and the
// seed data always agree on what each role actually grants.
// ---------------------------------------------------------------------------

function flattenRolePermissions(staffId: string, roleKey: keyof typeof ROLE_PRESETS): Permission[] {
  const granted = ROLE_PRESETS[roleKey];
  const rows: Permission[] = [];
  const catalogResources: { key: string; actions: string[] }[] = [
    { key: "products", actions: ["view", "create", "edit", "delete"] },
    { key: "categories", actions: ["view", "create", "edit", "delete"] },
    { key: "stock", actions: ["view", "create"] },
    { key: "invoices", actions: ["view", "create", "edit", "delete", "edit_price", "cancel"] },
    { key: "khata", actions: ["view", "adjust"] },
    { key: "purchases", actions: ["view", "create", "edit"] },
    { key: "customers", actions: ["view", "create", "edit"] },
    { key: "suppliers", actions: ["view", "create", "edit", "adjust"] },
    { key: "expenses", actions: ["view", "create", "edit"] },
    { key: "reports", actions: ["view"] },
    { key: "staff", actions: ["view", "create", "edit", "delete"] },
    { key: "settings", actions: ["view", "edit"] },
  ];
  for (const resource of catalogResources) {
    const grantedActions = new Set(granted[resource.key] ?? []);
    for (const action of resource.actions) {
      rows.push({
        id: id("perm"),
        staffId,
        resource: resource.key,
        action,
        granted: grantedActions.has(action),
      });
    }
  }
  return rows;
}

export function buildStaff(): Staff[] {
  const staff: Staff[] = [];

  // Row 0: the owner — never editable/removable in the UI (checked via
  // `role === "Owner"`, since the real Staff model has no isOwner flag).
  const ownerId = id("staff");
  staff.push({
    id: ownerId,
    businessId: BUSINESS_ID,
    accountId: "me",
    name: NEPALI_FULL_NAMES[0],
    phone: randomPhone(),
    email: "owner@example.com",
    role: "Owner",
    status: "ACTIVE",
    permissions: flattenRolePermissions(ownerId, "Manager").map((p) => ({ ...p, granted: true })),
    joinedAt: daysAgo(400).toISOString(),
  });

  const roster: { role: keyof typeof ROLE_PRESETS; status: Staff["status"] }[] = [
    { role: "Manager", status: "ACTIVE" },
    { role: "Cashier", status: "ACTIVE" },
    { role: "Cashier", status: "ACTIVE" },
    { role: "Stock keeper", status: "ACTIVE" },
    { role: "Accountant", status: "INVITED" },
    { role: "Cashier", status: "INACTIVE" },
  ];
  const names = generateUniqueNames(roster.length);

  roster.forEach((r, i) => {
    const staffId = id("staff");
    const name = names[i];
    staff.push({
      id: staffId,
      businessId: BUSINESS_ID,
      accountId: r.status === "INVITED" ? null : `acct-${staffId}`,
      name,
      phone: randomPhone(),
      email: Math.random() < 0.7 ? `${name.toLowerCase().replace(/\s+/g, ".")}@example.com` : "",
      role: r.role,
      status: r.status,
      permissions: flattenRolePermissions(staffId, r.role),
      joinedAt: daysAgo(200 - i * 20).toISOString(),
    });
  });

  return staff;
}

// ---------------------------------------------------------------------------
// Audit log — 500+ entries over 90 days, referencing real staff/products/
// invoices/purchases/customers so entity links on the audit-log page
// resolve to something real.
// ---------------------------------------------------------------------------

interface AuditLogTemplate {
  action: string;
  entityType: string;
  label: (ctx: { name: string }) => string;
  withDiff?: boolean;
}

const AUDIT_TEMPLATES: AuditLogTemplate[] = [
  { action: "invoice.issued", entityType: "invoice", label: (c) => `Issued invoice #${c.name}` },
  { action: "invoice.cancelled", entityType: "invoice", label: (c) => `Cancelled invoice #${c.name}`, withDiff: true },
  { action: "invoice.payment_recorded", entityType: "invoice", label: (c) => `Recorded payment on invoice #${c.name}` },
  { action: "product.created", entityType: "product", label: (c) => `Created product "${c.name}"` },
  { action: "product.updated", entityType: "product", label: (c) => `Updated product "${c.name}"`, withDiff: true },
  { action: "product.deactivated", entityType: "product", label: (c) => `Deactivated product "${c.name}"` },
  { action: "stock.adjusted", entityType: "product", label: (c) => `Adjusted stock for "${c.name}"`, withDiff: true },
  { action: "customer.created", entityType: "customer", label: (c) => `Added customer "${c.name}"` },
  { action: "khata.payment_recorded", entityType: "customer", label: (c) => `Recorded khata payment for "${c.name}"` },
  { action: "khata.adjustment", entityType: "customer", label: (c) => `Adjusted khata balance for "${c.name}"`, withDiff: true },
  { action: "purchase.received", entityType: "purchase", label: (c) => `Received purchase #${c.name}` },
  { action: "purchase.payment_recorded", entityType: "purchase", label: (c) => `Recorded payment on purchase #${c.name}` },
  { action: "supplier.adjustment", entityType: "supplier", label: (c) => `Adjusted supplier balance for "${c.name}"`, withDiff: true },
  { action: "expense.created", entityType: "expense", label: (c) => `Logged expense — ${c.name}` },
  { action: "staff.invited", entityType: "staff", label: (c) => `Invited "${c.name}" to join` },
  { action: "staff.permissions_updated", entityType: "staff", label: (c) => `Updated permissions for "${c.name}"`, withDiff: true },
  { action: "staff.removed", entityType: "staff", label: (c) => `Removed "${c.name}" from staff` },
  { action: "settings.updated", entityType: "business", label: () => "Updated business settings", withDiff: true },
];

const IP_POOL = ["103.90.12.4", "110.44.118.201", "202.70.56.33", "27.34.19.88"];
const DEVICE_POOL = ["Chrome on Windows", "Chrome on Android", "Safari on iPhone", "Firefox on Windows"];

export function buildAuditLogEntries(
  staff: Staff[],
  invoices: SeedInvoice[],
  products: Product[],
  purchases: SeedPurchase[],
  customers: Customer[],
  suppliers: Supplier[],
  expenses: Expense[],
): AuditLogEntry[] {
  const actors = staff.filter((s) => s.status === "ACTIVE");
  const entries: AuditLogEntry[] = [];

  function subjectFor(entityType: string): { id: string | null; name: string } {
    switch (entityType) {
      case "invoice": {
        const inv = pick(invoices);
        return { id: inv.id, name: inv.invoiceNumber };
      }
      case "product": {
        const p = pick(products);
        return { id: p.id, name: p.name };
      }
      case "purchase": {
        const p = pick(purchases);
        return { id: p.id, name: p.purchaseNumber };
      }
      case "customer": {
        const c = pick(customers);
        return { id: c.id, name: c.name };
      }
      case "supplier": {
        const s = pick(suppliers);
        return { id: s.id, name: s.name };
      }
      case "expense": {
        const e = pick(expenses);
        return { id: e.id, name: e.category };
      }
      case "staff": {
        const s = pick(staff);
        return { id: s.id, name: s.name };
      }
      default:
        return { id: null, name: "" };
    }
  }

  for (let i = 0; i < 540; i++) {
    const template = pick(AUDIT_TEMPLATES);
    const actor = pick(actors);
    const subject = subjectFor(template.entityType);
    const dayOffset = Math.floor(Math.random() * 90);
    const createdAt = daysAgo(dayOffset, 8 + Math.floor(Math.random() * 11), Math.floor(Math.random() * 60)).toISOString();

    entries.push({
      id: id("audit"),
      businessId: BUSINESS_ID,
      actorId: actor.id,
      actorName: actor.name,
      action: template.action,
      actionLabel: template.label({ name: subject.name }),
      entityType: template.entityType,
      entityId: subject.id,
      ip: pick(IP_POOL),
      device: pick(DEVICE_POOL),
      before: template.withDiff ? { status: "before-value" } : null,
      after: template.withDiff ? { status: "after-value" } : null,
      createdAt,
    });
  }

  entries.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return entries;
}
