/**
 * Products, categories, stock, and the dashboard aggregate — stateful mock
 * routes backed by business-dataset.ts (replacing the default
 * orval-generated faker mocks for these domains, which can't support
 * search/filter/sort or persisted mutations). See fixtures/business-seed.ts
 * for where the demo data itself comes from.
 */
import { http, HttpResponse } from "msw";
import type { RequestHandler } from "msw";
import type { Product } from "@/api/generated/models/product";
import type { Category } from "@/api/generated/models/category";
import type { Invoice } from "@/api/generated/models/invoice";
import { getDataset, nextMockId, type BusinessDataset } from "./business-dataset";
import { getScenario } from "./scenario";
import {
  applySlowScenario,
  conflictError,
  planLimitReachedError,
  rotatingError,
  validationError,
} from "./scenario-responses";
import { MOCK_AUTH_USER } from "./mock-session";
import type { FlatStockTransaction } from "./fixtures/business-seed";

/**
 * Products store only `categoryId`; `category` is always re-derived from
 * the live categories list at read time (never trusted from whatever's
 * sitting on the stored object) — otherwise a renamed/moved category would
 * leave every product pointing at it showing a stale embedded name, and
 * (the bug this actually caught) the seed data hardcodes `category: null`
 * on every product despite setting a real `categoryId`.
 */
function withCategory(dataset: BusinessDataset, product: Product): Product {
  return { ...product, category: dataset.categories.find((c) => c.id === product.categoryId) ?? null };
}

/**
 * A product with any stock transaction, invoice line, or purchase line
 * against it can never be deleted — only deactivated — per the Phase 4
 * follow-up fix. docs/backend-gaps.md documents that the real server's
 * ProductService.remove() doesn't enforce this at all today (plain
 * `repo.remove()`, no history check), so this mock is slightly ahead of
 * the real API on purpose.
 */
function productHasHistory(dataset: BusinessDataset, productId: string): boolean {
  return (
    dataset.stockTransactions.some((t) => t.productId === productId) ||
    dataset.invoices.some((inv) => inv.items.some((it) => it.productId === productId)) ||
    dataset.purchases.some((p) => p.items.some((it) => it.productId === productId))
  );
}

/** Product + the computed `hasHistory` flag the Products UI uses to show Delete vs. Deactivate. */
function withProductMeta(dataset: BusinessDataset, product: Product): Product & { hasHistory: boolean } {
  return { ...withCategory(dataset, product), hasHistory: productHasHistory(dataset, product.id) };
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function startOfDay(d: Date): Date {
  const r = new Date(d);
  r.setHours(0, 0, 0, 0);
  return r;
}

// ---------------------------------------------------------------------------
// Products
// ---------------------------------------------------------------------------

function productsHandlers(): RequestHandler[] {
  return [
    http.get("*/businesses/:businessId/products", async ({ params, request }) => {
      await applySlowScenario();
      const scenario = getScenario();
      if (scenario === "errors") return rotatingError("products-list");
      const dataset = getDataset(String(params.businessId));
      const url = new URL(request.url);
      const search = url.searchParams.get("search")?.toLowerCase().trim() ?? "";
      const categoryId = url.searchParams.get("categoryId");
      const status = url.searchParams.get("status");
      const stockState = url.searchParams.get("stockState");
      const lowStockParam = url.searchParams.get("lowStock");
      const sortField = url.searchParams.get("sortField") ?? "name";
      const sortDir = url.searchParams.get("sortDir") === "desc" ? "desc" : "asc";
      const page = Number(url.searchParams.get("page") ?? "1");
      const limit = Math.min(Number(url.searchParams.get("limit") ?? "25"), 100);

      let items = scenario === "empty" ? [] : [...dataset.products];

      if (search) {
        items = items.filter(
          (p) =>
            p.name.toLowerCase().includes(search) ||
            p.sku.toLowerCase().includes(search) ||
            p.barcode.toLowerCase().includes(search),
        );
      }
      if (categoryId) items = items.filter((p) => p.categoryId === categoryId);
      if (status) items = items.filter((p) => p.status === status);
      if (stockState === "out") items = items.filter((p) => p.currentStock === 0);
      else if (stockState === "low") items = items.filter((p) => p.currentStock > 0 && p.currentStock <= p.minStock);
      else if (stockState === "in") items = items.filter((p) => p.currentStock > p.minStock);
      if (lowStockParam === "true") items = items.filter((p) => p.currentStock <= p.minStock);

      items.sort((a, b) => {
        let cmp: number;
        if (sortField === "stock") cmp = a.currentStock - b.currentStock;
        else if (sortField === "sellingPrice") cmp = a.sellingPrice - b.sellingPrice;
        else if (sortField === "updatedAt") cmp = a.createdAt.localeCompare(b.createdAt);
        else cmp = a.name.localeCompare(b.name);
        return sortDir === "desc" ? -cmp : cmp;
      });

      const total = items.length;
      const start = (page - 1) * limit;
      return HttpResponse.json({
        data: items.slice(start, start + limit).map((p) => withProductMeta(dataset, p)),
        meta: { page, limit, total },
      });
    }),

    http.get("*/businesses/:businessId/products/:id", async ({ params }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return rotatingError("product-one");
      const dataset = getDataset(String(params.businessId));
      const product = dataset.products.find((p) => p.id === params.id);
      if (!product) {
        return HttpResponse.json({ statusCode: 404, message: "Product not found" }, { status: 404 });
      }
      return HttpResponse.json(withProductMeta(dataset, product));
    }),

    http.post("*/businesses/:businessId/products", async ({ params, request }) => {
      await applySlowScenario();
      const scenario = getScenario();
      if (scenario === "errors") return validationError({ name: "Enter a product name." });
      if (scenario === "plan-limit") return planLimitReachedError("products", 20, 20);

      const businessId = String(params.businessId);
      const dataset = getDataset(businessId);
      const body = (await request.json().catch(() => ({}))) as Partial<Product>;

      if (!body.name?.trim()) return validationError({ name: "Enter a product name." });
      if (body.sku && dataset.products.some((p) => p.sku === body.sku)) {
        return conflictError("A product with this SKU already exists.", {
          sku: "This SKU is already in use.",
        });
      }

      const now = new Date().toISOString();
      const product: Product = {
        id: nextMockId("prod"),
        businessId,
        categoryId: body.categoryId ?? null,
        category: dataset.categories.find((c) => c.id === body.categoryId) ?? null,
        name: body.name.trim(),
        sku: body.sku || `SKU-${Date.now().toString(36).toUpperCase()}`,
        barcode: body.barcode ?? "",
        brand: body.brand ?? "",
        unit: body.unit || "piece",
        purchasePrice: body.purchasePrice ?? 0,
        sellingPrice: body.sellingPrice ?? 0,
        taxRate: body.taxRate ?? 0,
        description: body.description ?? "",
        images: [],
        currentStock: body.currentStock ?? 0,
        minStock: body.minStock ?? 0,
        status: body.status ?? "ACTIVE",
        createdAt: now,
      };
      dataset.products.push(product);

      if (product.currentStock > 0) {
        dataset.stockTransactions.unshift({
          id: nextMockId("sxn"),
          businessId,
          productId: product.id,
          productName: product.name,
          type: "STOCK_IN",
          quantity: product.currentStock,
          prevStock: 0,
          newStock: product.currentStock,
          reason: "Opening stock",
          reference: null,
          performedBy: MOCK_AUTH_USER.fullName ?? "You",
          createdAt: now,
        });
      }
      return HttpResponse.json(product, { status: 201 });
    }),

    http.patch("*/businesses/:businessId/products/:id", async ({ params, request }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return validationError({ sellingPrice: "Enter a valid price." });
      const dataset = getDataset(String(params.businessId));
      const product = dataset.products.find((p) => p.id === params.id);
      if (!product) {
        return HttpResponse.json({ statusCode: 404, message: "Product not found" }, { status: 404 });
      }
      const body = (await request.json().catch(() => ({}))) as Partial<Product>;
      if (
        body.sku &&
        body.sku !== product.sku &&
        dataset.products.some((p) => p.sku === body.sku && p.id !== product.id)
      ) {
        return conflictError("A product with this SKU already exists.", {
          sku: "This SKU is already in use.",
        });
      }
      Object.assign(product, body);
      return HttpResponse.json(withProductMeta(dataset, product));
    }),

    http.delete("*/businesses/:businessId/products/:id", async ({ params }) => {
      await applySlowScenario();
      const dataset = getDataset(String(params.businessId));
      const idx = dataset.products.findIndex((p) => p.id === params.id);
      if (idx === -1) {
        return HttpResponse.json({ statusCode: 404, message: "Product not found" }, { status: 404 });
      }
      if (productHasHistory(dataset, dataset.products[idx].id)) {
        return conflictError(
          "This product has stock, sales, or purchase history and can't be deleted — deactivate it instead.",
        );
      }
      dataset.products.splice(idx, 1);
      return HttpResponse.json({ message: "Product deleted." });
    }),
  ];
}

// ---------------------------------------------------------------------------
// Stock
// ---------------------------------------------------------------------------

function recordTransaction(
  dataset: BusinessDataset,
  product: Product,
  type: FlatStockTransaction["type"],
  quantity: number,
  prevStock: number,
  newStock: number,
  reason: string,
): FlatStockTransaction {
  const txn: FlatStockTransaction = {
    id: nextMockId("sxn"),
    businessId: product.businessId,
    productId: product.id,
    productName: product.name,
    type,
    quantity,
    prevStock,
    newStock,
    reason,
    reference: null,
    performedBy: MOCK_AUTH_USER.fullName ?? "You",
    createdAt: new Date().toISOString(),
  };
  dataset.stockTransactions.unshift(txn);
  return txn;
}

function stockHandlers(): RequestHandler[] {
  return [
    // Flat log — docs/backend-gaps.md gap #5.
    http.get("*/businesses/:businessId/stock-transactions", async ({ params, request }) => {
      await applySlowScenario();
      const scenario = getScenario();
      if (scenario === "errors") return rotatingError("stock-transactions-list");
      const dataset = getDataset(String(params.businessId));
      const url = new URL(request.url);
      const productId = url.searchParams.get("productId");
      const type = url.searchParams.get("type");
      const performedBy = url.searchParams.get("performedBy");
      const from = url.searchParams.get("from");
      const to = url.searchParams.get("to");
      const page = Number(url.searchParams.get("page") ?? "1");
      const limit = Math.min(Number(url.searchParams.get("limit") ?? "25"), 100);

      let items = scenario === "empty" ? [] : [...dataset.stockTransactions];
      if (productId) items = items.filter((t) => t.productId === productId);
      if (type) items = items.filter((t) => t.type === type);
      if (performedBy) items = items.filter((t) => t.performedBy === performedBy);
      if (from) items = items.filter((t) => t.createdAt >= from);
      if (to) items = items.filter((t) => t.createdAt <= to);

      const total = items.length;
      const start = (page - 1) * limit;
      return HttpResponse.json({ data: items.slice(start, start + limit), meta: { page, limit, total } });
    }),

    http.get("*/businesses/:businessId/products/:productId/stock-transactions", async ({ params, request }) => {
      await applySlowScenario();
      const dataset = getDataset(String(params.businessId));
      const url = new URL(request.url);
      const page = Number(url.searchParams.get("page") ?? "1");
      const limit = Math.min(Number(url.searchParams.get("limit") ?? "25"), 100);
      const items = dataset.stockTransactions.filter((t) => t.productId === params.productId);
      const start = (page - 1) * limit;
      return HttpResponse.json({
        data: items.slice(start, start + limit),
        meta: { page, limit, total: items.length },
      });
    }),

    http.post(
      "*/businesses/:businessId/products/:productId/stock-transactions/stock-in",
      async ({ params, request }) => {
        await applySlowScenario();
        if (getScenario() === "errors") return validationError({ quantity: "Enter a quantity greater than 0." });
        const dataset = getDataset(String(params.businessId));
        const product = dataset.products.find((p) => p.id === params.productId);
        if (!product) {
          return HttpResponse.json({ statusCode: 404, message: "Product not found" }, { status: 404 });
        }
        const body = (await request.json().catch(() => ({}))) as { quantity?: number; reason?: string };
        const quantity = Number(body.quantity ?? 0);
        if (!Number.isInteger(quantity) || quantity <= 0) {
          return validationError({ quantity: "Enter a whole number greater than 0." });
        }
        const prevStock = product.currentStock;
        product.currentStock = prevStock + quantity;
        const txn = recordTransaction(
          dataset,
          product,
          "STOCK_IN",
          quantity,
          prevStock,
          product.currentStock,
          body.reason || "Restock from supplier",
        );
        return HttpResponse.json(txn, { status: 201 });
      },
    ),

    http.post(
      "*/businesses/:businessId/products/:productId/stock-transactions/stock-out",
      async ({ params, request }) => {
        await applySlowScenario();
        if (getScenario() === "errors") return validationError({ quantity: "Enter a valid quantity." });
        const dataset = getDataset(String(params.businessId));
        const product = dataset.products.find((p) => p.id === params.productId);
        if (!product) {
          return HttpResponse.json({ statusCode: 404, message: "Product not found" }, { status: 404 });
        }
        const body = (await request.json().catch(() => ({}))) as { quantity?: number; reason?: string };
        const quantity = Number(body.quantity ?? 0);
        if (!Number.isInteger(quantity) || quantity <= 0) {
          return validationError({ quantity: "Enter a whole number greater than 0." });
        }
        if (quantity > product.currentStock) {
          return validationError({
            quantity: `Only ${product.currentStock} in stock — can't remove more than that.`,
          });
        }
        const prevStock = product.currentStock;
        product.currentStock = prevStock - quantity;
        const txn = recordTransaction(
          dataset,
          product,
          "STOCK_OUT",
          -quantity,
          prevStock,
          product.currentStock,
          body.reason || "Damaged",
        );
        return HttpResponse.json(txn, { status: 201 });
      },
    ),

    http.post(
      "*/businesses/:businessId/products/:productId/stock-transactions/adjustment",
      async ({ params, request }) => {
        await applySlowScenario();
        if (getScenario() === "errors") return validationError({ reason: "A reason is required." });
        const dataset = getDataset(String(params.businessId));
        const product = dataset.products.find((p) => p.id === params.productId);
        if (!product) {
          return HttpResponse.json({ statusCode: 404, message: "Product not found" }, { status: 404 });
        }
        const body = (await request.json().catch(() => ({}))) as { quantity?: number; reason?: string };
        const newStock = Number(body.quantity ?? 0);
        if (!Number.isInteger(newStock) || newStock < 0) {
          return validationError({ quantity: "Enter a valid counted quantity." });
        }
        if (!body.reason?.trim()) return validationError({ reason: "A reason is required." });
        const prevStock = product.currentStock;
        product.currentStock = newStock;
        const txn = recordTransaction(
          dataset,
          product,
          "ADJUSTMENT",
          newStock - prevStock,
          prevStock,
          newStock,
          body.reason,
        );
        return HttpResponse.json(txn, { status: 201 });
      },
    ),
  ];
}

// ---------------------------------------------------------------------------
// Categories
// ---------------------------------------------------------------------------

function categoriesHandlers(): RequestHandler[] {
  return [
    http.get("*/businesses/:businessId/categories", async ({ params, request }) => {
      await applySlowScenario();
      const scenario = getScenario();
      if (scenario === "errors") return rotatingError("categories-list");
      const dataset = getDataset(String(params.businessId));
      const url = new URL(request.url);
      const search = url.searchParams.get("search")?.toLowerCase().trim() ?? "";
      let items = scenario === "empty" ? [] : [...dataset.categories];
      if (search) items = items.filter((c) => c.name.toLowerCase().includes(search));
      return HttpResponse.json({ data: items, meta: { page: 1, limit: items.length, total: items.length } });
    }),

    http.get("*/businesses/:businessId/categories/:id", async ({ params }) => {
      await applySlowScenario();
      const dataset = getDataset(String(params.businessId));
      const category = dataset.categories.find((c) => c.id === params.id);
      if (!category) {
        return HttpResponse.json({ statusCode: 404, message: "Category not found" }, { status: 404 });
      }
      return HttpResponse.json(category);
    }),

    http.post("*/businesses/:businessId/categories", async ({ params, request }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return validationError({ name: "Enter a category name." });
      const businessId = String(params.businessId);
      const dataset = getDataset(businessId);
      const body = (await request.json().catch(() => ({}))) as { name?: string; parentId?: string | null };
      if (!body.name?.trim()) return validationError({ name: "Enter a category name." });
      const category: Category = {
        id: nextMockId("cat"),
        businessId,
        name: body.name.trim(),
        parentId: body.parentId ?? null,
      };
      dataset.categories.push(category);
      return HttpResponse.json(category, { status: 201 });
    }),

    http.patch("*/businesses/:businessId/categories/:id", async ({ params, request }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return validationError({ name: "Enter a category name." });
      const dataset = getDataset(String(params.businessId));
      const category = dataset.categories.find((c) => c.id === params.id);
      if (!category) {
        return HttpResponse.json({ statusCode: 404, message: "Category not found" }, { status: 404 });
      }
      const body = (await request.json().catch(() => ({}))) as { name?: string; parentId?: string | null };

      if (body.parentId) {
        let cursor: string | null = body.parentId;
        const visited = new Set<string>();
        while (cursor) {
          if (cursor === category.id) {
            return validationError({ parentId: "Can't move a category into its own child." });
          }
          if (visited.has(cursor)) break;
          visited.add(cursor);
          cursor = dataset.categories.find((c) => c.id === cursor)?.parentId ?? null;
        }
      }
      if (body.name !== undefined) category.name = body.name.trim();
      if (body.parentId !== undefined) category.parentId = body.parentId;
      return HttpResponse.json(category);
    }),

    http.delete("*/businesses/:businessId/categories/:id", async ({ params }) => {
      await applySlowScenario();
      const dataset = getDataset(String(params.businessId));
      const idx = dataset.categories.findIndex((c) => c.id === params.id);
      if (idx === -1) {
        return HttpResponse.json({ statusCode: 404, message: "Category not found" }, { status: 404 });
      }
      // The real DELETE doesn't carry a reassignment target — the UI
      // reassigns affected products' categoryId via PATCH before calling
      // this, same as the real API would require.
      dataset.categories.splice(idx, 1);
      return HttpResponse.json({ message: "Category deleted." });
    }),
  ];
}

// ---------------------------------------------------------------------------
// Customers / suppliers / purchases / invoices — list-only (no CRUD pages
// for these yet; they exist so the dashboard and product/stock pages have
// real, consistent data to read).
// ---------------------------------------------------------------------------

// Customers and invoices moved to handlers-customers.ts / handlers-invoices.ts
// (Phase 5 — full CRUD + khata ledger + status transitions, not just a
// read-only list). Suppliers and purchases stay list-only here; there's
// still no CRUD UI for them.
function businessDataListHandlers(): RequestHandler[] {
  return [
    http.get("*/businesses/:businessId/suppliers", async ({ params }) => {
      await applySlowScenario();
      const scenario = getScenario();
      if (scenario === "errors") return rotatingError("suppliers-list");
      const dataset = getDataset(String(params.businessId));
      const items = scenario === "empty" ? [] : dataset.suppliers;
      return HttpResponse.json({ data: items, meta: { page: 1, limit: items.length, total: items.length } });
    }),
    http.get("*/businesses/:businessId/purchases", async ({ params }) => {
      await applySlowScenario();
      const scenario = getScenario();
      if (scenario === "errors") return rotatingError("purchases-list");
      const dataset = getDataset(String(params.businessId));
      const items = scenario === "empty" ? [] : dataset.purchases;
      return HttpResponse.json({ data: items, meta: { page: 1, limit: items.length, total: items.length } });
    }),
  ];
}

// ---------------------------------------------------------------------------
// Dashboard aggregate — docs/backend-gaps.md gap #13 (added alongside this).
// ---------------------------------------------------------------------------

function buildTrend(invoices: Invoice[], days: number) {
  const trend: { date: string; total: number; previousTotal: number }[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const dayStart = startOfDay(new Date(Date.now() - i * 86_400_000));
    const dayEnd = new Date(dayStart.getTime() + 86_400_000 - 1);
    const prevDayStart = startOfDay(new Date(dayStart.getTime() - days * 86_400_000));
    const prevDayEnd = new Date(prevDayStart.getTime() + 86_400_000 - 1);

    const total = invoices
      .filter((inv) => {
        const t = new Date(inv.createdAt).getTime();
        return t >= dayStart.getTime() && t <= dayEnd.getTime();
      })
      .reduce((s, inv) => s + inv.total, 0);
    const previousTotal = invoices
      .filter((inv) => {
        const t = new Date(inv.createdAt).getTime();
        return t >= prevDayStart.getTime() && t <= prevDayEnd.getTime();
      })
      .reduce((s, inv) => s + inv.total, 0);

    trend.push({ date: dayStart.toISOString().slice(0, 10), total: round2(total), previousTotal: round2(previousTotal) });
  }
  return trend;
}

function emptyDashboardSummary(from: Date, to: Date, trendDays: number) {
  return {
    range: { from: from.toISOString(), to: to.toISOString() },
    sales: { total: 0, previousTotal: 0, changePercent: 0 },
    cashVsCredit: { cash: 0, credit: 0 },
    receivables: { total: 0 },
    payables: { total: 0 },
    salesTrend: Array.from({ length: trendDays }, (_, i) => ({
      date: startOfDay(new Date(Date.now() - (trendDays - 1 - i) * 86_400_000)).toISOString().slice(0, 10),
      total: 0,
      previousTotal: 0,
    })),
    needsAttention: {
      lowStockCount: 0,
      outOfStockCount: 0,
      overdueCustomerCreditCount: 0,
      unpaidSupplierPurchasesCount: 0,
      draftInvoicesCount: 0,
    },
    recentInvoices: [],
    topProducts: [],
  };
}

function dashboardHandlers(): RequestHandler[] {
  return [
    http.get("*/businesses/:businessId/dashboard", async ({ params, request }) => {
      await applySlowScenario();
      const scenario = getScenario();
      if (scenario === "errors") return rotatingError("dashboard-summary");

      const dataset = getDataset(String(params.businessId));
      const url = new URL(request.url);
      const now = new Date();
      const to = url.searchParams.get("to") ? new Date(url.searchParams.get("to")!) : now;
      const from = url.searchParams.get("from") ? new Date(url.searchParams.get("from")!) : startOfDay(now);
      const trendDays = Number(url.searchParams.get("trendDays") ?? "30");

      if (scenario === "empty") {
        return HttpResponse.json(emptyDashboardSummary(from, to, trendDays));
      }

      const periodMs = Math.max(to.getTime() - from.getTime(), 1);
      const prevTo = new Date(from.getTime() - 1);
      const prevFrom = new Date(from.getTime() - periodMs - 1);

      const inRange = (iso: string, start: Date, end: Date) => {
        const t = new Date(iso).getTime();
        return t >= start.getTime() && t <= end.getTime();
      };

      const countedInvoices = dataset.invoices.filter((i) => i.status !== "DRAFT" && i.status !== "CANCELLED");
      const currentInvoices = countedInvoices.filter((i) => inRange(i.createdAt, from, to));
      const previousInvoices = countedInvoices.filter((i) => inRange(i.createdAt, prevFrom, prevTo));

      const salesTotal = round2(currentInvoices.reduce((s, i) => s + i.total, 0));
      const previousTotal = round2(previousInvoices.reduce((s, i) => s + i.total, 0));
      const changePercent =
        previousTotal > 0
          ? Math.round(((salesTotal - previousTotal) / previousTotal) * 100)
          : salesTotal > 0
            ? 100
            : 0;

      const cash = round2(
        currentInvoices.filter((i) => i.paymentMethod !== "CREDIT").reduce((s, i) => s + i.total, 0),
      );
      const credit = round2(
        currentInvoices.filter((i) => i.paymentMethod === "CREDIT").reduce((s, i) => s + i.total, 0),
      );

      const receivables = round2(dataset.customers.reduce((s, c) => s + c.outstanding, 0));
      const payables = round2(
        dataset.purchases
          .filter((p) => p.paymentStatus !== "PAID")
          .reduce((s, p) => s + (p.total - p.amountPaid), 0),
      );

      const salesTrend = buildTrend(countedInvoices, trendDays);

      const lowStockCount = dataset.products.filter((p) => p.currentStock > 0 && p.currentStock <= p.minStock).length;
      const outOfStockCount = dataset.products.filter((p) => p.currentStock === 0).length;
      const overdueCustomerCreditCount = dataset.customers.filter((c) => c.outstanding > 0).length;
      const unpaidSupplierPurchasesCount = dataset.purchases.filter((p) => p.paymentStatus !== "PAID").length;
      const draftInvoicesCount = dataset.invoices.filter((i) => i.status === "DRAFT").length;

      const recentInvoices = [...dataset.invoices]
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .slice(0, 5)
        .map((i) => ({
          id: i.id,
          invoiceNumber: i.invoiceNumber,
          customerName: i.customer?.name ?? "Walk-in customer",
          total: i.total,
          status: i.status,
          createdAt: i.createdAt,
        }));

      const productTotals = new Map<string, { name: string; unitsSold: number; revenue: number }>();
      for (const inv of currentInvoices) {
        for (const item of inv.items) {
          const entry = productTotals.get(item.productId) ?? {
            name: item.product?.name ?? "Unknown",
            unitsSold: 0,
            revenue: 0,
          };
          entry.unitsSold += item.quantity;
          entry.revenue += item.lineTotal;
          productTotals.set(item.productId, entry);
        }
      }
      const topProducts = [...productTotals.entries()]
        .map(([productId, v]) => ({ productId, name: v.name, unitsSold: v.unitsSold, revenue: round2(v.revenue) }))
        .sort((a, b) => b.revenue - a.revenue)
        .slice(0, 5);

      return HttpResponse.json({
        range: { from: from.toISOString(), to: to.toISOString() },
        sales: { total: salesTotal, previousTotal, changePercent },
        cashVsCredit: { cash, credit },
        receivables: { total: receivables },
        payables: { total: payables },
        salesTrend,
        needsAttention: {
          lowStockCount,
          outOfStockCount,
          overdueCustomerCreditCount,
          unpaidSupplierPurchasesCount,
          draftInvoicesCount,
        },
        recentInvoices,
        topProducts,
      });
    }),
  ];
}

export function businessHandlers(): RequestHandler[] {
  return [
    ...productsHandlers(),
    ...stockHandlers(),
    ...categoriesHandlers(),
    ...businessDataListHandlers(),
    ...dashboardHandlers(),
  ];
}
