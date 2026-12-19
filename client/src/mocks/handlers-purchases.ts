/**
 * Purchases — full CRUD + status transitions + payments, matching the real
 * generated `purchases.ts` client (status/payments endpoints are real)
 * except `items` on create, which the real `CreatePurchaseDto` doesn't
 * have at all — see docs/backend-gaps.md's new gap on this (same shape of
 * problem invoices' gap #19 used to be, before the backend added `items`
 * there). The mock accepts a superset body so the Purchases UI can exist
 * end to end against something.
 */
import { http, HttpResponse } from "msw";
import { TENANT_API_BASE } from "./api-base";
import type { RequestHandler } from "msw";
import type { Product } from "@/api/generated/models/product";
import { getDataset, nextMockId, type BusinessDataset } from "./business-dataset";
import { getScenario } from "./scenario";
import { applySlowScenario, rotatingError, validationError } from "./scenario-responses";
import { MOCK_AUTH_USER } from "./mock-session";
import type { SeedPurchase } from "./fixtures/business-seed";
import { recordSupplierLedgerEntry } from "./handlers-suppliers";

interface PurchaseItemBody {
  productId: string;
  quantity: number;
  unitCost: number;
}

interface CreatePurchaseBody {
  supplierId: string;
  purchaseDate?: string;
  tax?: number;
  discount?: number;
  initialPaymentAmount?: number;
  items: PurchaseItemBody[];
  status?: "ORDERED" | "RECEIVED";
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/** Adds stock + a STOCK_IN transaction per line, and a "purchase" debit on the supplier ledger — called on create-as-received and on the ORDERED->RECEIVED transition alike. */
function applyReceiveSideEffects(dataset: BusinessDataset, businessId: string, purchase: SeedPurchase): void {
  for (const item of purchase.items) {
    const product = dataset.products.find((p) => p.id === item.productId);
    if (!product) continue;
    const prevStock = product.currentStock;
    product.currentStock = prevStock + item.quantity;
    dataset.stockTransactions.unshift({
      id: nextMockId("sxn"),
      businessId,
      productId: product.id,
      productName: product.name,
      type: "STOCK_IN",
      quantity: item.quantity,
      prevStock,
      newStock: product.currentStock,
      reason: `Purchase received — ${purchase.purchaseNumber}`,
      reference: `Purchase ${purchase.purchaseNumber}`,
      performedBy: MOCK_AUTH_USER.fullName ?? "You",
      createdAt: new Date().toISOString(),
    });
  }
  recordSupplierLedgerEntry(dataset, businessId, purchase.supplierId, "purchase", purchase.total, 0, purchase.purchaseNumber);
  if (purchase.amountPaid > 0) {
    recordSupplierLedgerEntry(dataset, businessId, purchase.supplierId, "payment", 0, purchase.amountPaid, `Payment — ${purchase.purchaseNumber}`);
  }
}

/** Reverses a previously-received purchase's stock and ledger effect — RETURN transaction per line, an "adjustment" reversing whatever's still unpaid. */
function applyCancelSideEffects(dataset: BusinessDataset, businessId: string, purchase: SeedPurchase): void {
  for (const item of purchase.items) {
    const product = dataset.products.find((p) => p.id === item.productId);
    if (!product) continue;
    const prevStock = product.currentStock;
    product.currentStock = Math.max(0, prevStock - item.quantity);
    dataset.stockTransactions.unshift({
      id: nextMockId("sxn"),
      businessId,
      productId: product.id,
      productName: product.name,
      type: "RETURN",
      quantity: -(prevStock - product.currentStock),
      prevStock,
      newStock: product.currentStock,
      reason: `Purchase cancelled — ${purchase.purchaseNumber}`,
      reference: `Purchase ${purchase.purchaseNumber}`,
      performedBy: MOCK_AUTH_USER.fullName ?? "You",
      createdAt: new Date().toISOString(),
    });
  }
  const remainingOwed = round2(purchase.total - purchase.amountPaid);
  if (remainingOwed > 0) {
    recordSupplierLedgerEntry(dataset, businessId, purchase.supplierId, "adjustment", 0, remainingOwed, `Cancelled — ${purchase.purchaseNumber}`);
  }
}

export function purchasesHandlers(): RequestHandler[] {
  return [
    http.get(`${TENANT_API_BASE}/businesses/:businessId/purchases`, async ({ params, request }) => {
      await applySlowScenario();
      const scenario = getScenario();
      if (scenario === "errors") return rotatingError("purchases-list");
      const dataset = getDataset(String(params.businessId));
      const url = new URL(request.url);
      const search = url.searchParams.get("search")?.toLowerCase().trim() ?? "";
      const status = url.searchParams.get("status");
      const paymentStatus = url.searchParams.get("paymentStatus");
      const supplierId = url.searchParams.get("supplierId");
      const from = url.searchParams.get("from");
      const to = url.searchParams.get("to");
      const page = Number(url.searchParams.get("page") ?? "1");
      const limit = Math.min(Number(url.searchParams.get("limit") ?? "25"), 100);

      let items = scenario === "empty" ? [] : [...dataset.purchases];
      if (search) {
        items = items.filter(
          (p) => p.purchaseNumber.toLowerCase().includes(search) || p.supplier.name.toLowerCase().includes(search),
        );
      }
      if (status) items = items.filter((p) => p.status === status);
      if (paymentStatus) items = items.filter((p) => p.paymentStatus === paymentStatus);
      if (supplierId) items = items.filter((p) => p.supplierId === supplierId);
      if (from) items = items.filter((p) => p.createdAt >= from);
      if (to) items = items.filter((p) => p.createdAt <= to);

      const summary = {
        totalPurchases: round2(items.reduce((s, p) => s + p.total, 0)),
        totalPaid: round2(items.reduce((s, p) => s + p.amountPaid, 0)),
        totalDue: round2(items.reduce((s, p) => s + (p.total - p.amountPaid), 0)),
      };

      const total = items.length;
      const start = (page - 1) * limit;
      return HttpResponse.json({ data: items.slice(start, start + limit), meta: { page, limit, total }, summary });
    }),

    http.get(`${TENANT_API_BASE}/businesses/:businessId/purchases/:id`, async ({ params }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return rotatingError("purchase-one");
      const dataset = getDataset(String(params.businessId));
      const purchase = dataset.purchases.find((p) => p.id === params.id);
      if (!purchase) return HttpResponse.json({ statusCode: 404, message: "Purchase not found" }, { status: 404 });
      return HttpResponse.json(purchase);
    }),

    http.post(`${TENANT_API_BASE}/businesses/:businessId/purchases`, async ({ params, request }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return validationError({ items: "Add at least one item." });
      const businessId = String(params.businessId);
      const dataset = getDataset(businessId);
      const body = (await request.json().catch(() => ({}))) as CreatePurchaseBody;

      const supplier = dataset.suppliers.find((s) => s.id === body.supplierId);
      if (!supplier) return validationError({ supplierId: "Pick a supplier." });
      if (!body.items?.length) return validationError({ items: "Add at least one item." });

      const items = body.items.map((it) => {
        const product = dataset.products.find((p) => p.id === it.productId) as Product;
        return {
          id: nextMockId("pitem"),
          purchaseId: "",
          productId: it.productId,
          product,
          quantity: it.quantity,
          unitCost: it.unitCost,
          lineTotal: round2(it.quantity * it.unitCost),
        };
      });
      const subtotal = round2(items.reduce((s, it) => s + it.lineTotal, 0));
      const tax = round2(body.tax ?? 0);
      const discount = round2(body.discount ?? 0);
      const total = round2(subtotal + tax - discount);
      const status: SeedPurchase["status"] = body.status === "RECEIVED" ? "RECEIVED" : "ORDERED";
      const amountPaid = status === "RECEIVED" ? round2(Math.min(body.initialPaymentAmount ?? 0, total)) : 0;
      const paymentStatus: SeedPurchase["paymentStatus"] =
        status !== "RECEIVED" ? "UNPAID" : amountPaid >= total ? "PAID" : amountPaid > 0 ? "PARTIAL" : "UNPAID";

      const purchaseId = nextMockId("purch");
      const createdAt = body.purchaseDate ? new Date(body.purchaseDate).toISOString() : new Date().toISOString();
      const purchase: SeedPurchase = {
        id: purchaseId,
        businessId,
        supplierId: supplier.id,
        supplier,
        purchaseNumber: `PUR-${String(dataset.purchases.length + 1).padStart(5, "0")}`,
        purchaseDate: createdAt,
        subtotal,
        tax,
        discount,
        total,
        paymentStatus,
        amountPaid,
        status,
        items: items.map((it) => ({ ...it, purchaseId })),
        createdAt,
      };
      dataset.purchases.unshift(purchase);
      if (status === "RECEIVED") applyReceiveSideEffects(dataset, businessId, purchase);
      return HttpResponse.json(purchase, { status: 201 });
    }),

    http.patch(`${TENANT_API_BASE}/businesses/:businessId/purchases/:id/status`, async ({ params, request }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return validationError({ status: "Invalid status transition." });
      const businessId = String(params.businessId);
      const dataset = getDataset(businessId);
      const purchase = dataset.purchases.find((p) => p.id === params.id);
      if (!purchase) return HttpResponse.json({ statusCode: 404, message: "Purchase not found" }, { status: 404 });
      const body = (await request.json().catch(() => ({}))) as { status?: string };

      if (body.status === "RECEIVED") {
        if (purchase.status !== "ORDERED") {
          return validationError({ status: "Only an ordered purchase can be received." });
        }
        purchase.status = "RECEIVED";
        applyReceiveSideEffects(dataset, businessId, purchase);
      } else if (body.status === "CANCELLED") {
        if (purchase.status === "CANCELLED") {
          return validationError({ status: "This purchase is already cancelled." });
        }
        const wasReceived = purchase.status === "RECEIVED";
        purchase.status = "CANCELLED";
        if (wasReceived) applyCancelSideEffects(dataset, businessId, purchase);
      } else {
        return validationError({ status: "Invalid status transition." });
      }
      return HttpResponse.json(purchase);
    }),

    http.post(`${TENANT_API_BASE}/businesses/:businessId/purchases/:id/payments`, async ({ params, request }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return validationError({ amount: "Enter a valid amount." });
      const businessId = String(params.businessId);
      const dataset = getDataset(businessId);
      const purchase = dataset.purchases.find((p) => p.id === params.id);
      if (!purchase) return HttpResponse.json({ statusCode: 404, message: "Purchase not found" }, { status: 404 });
      if (purchase.status !== "RECEIVED") {
        return validationError({ amount: "Only a received purchase can be paid against." });
      }
      const body = (await request.json().catch(() => ({}))) as { amount?: number };
      const amount = Number(body.amount ?? 0);
      const due = round2(purchase.total - purchase.amountPaid);
      if (!amount || amount <= 0) return validationError({ amount: "Enter an amount greater than 0." });
      if (amount > due) return validationError({ amount: `Can't pay more than the ${due} due.` });

      purchase.amountPaid = round2(purchase.amountPaid + amount);
      purchase.paymentStatus = purchase.amountPaid >= purchase.total ? "PAID" : "PARTIAL";
      recordSupplierLedgerEntry(dataset, businessId, purchase.supplierId, "payment", 0, amount, `Payment — ${purchase.purchaseNumber}`);
      return HttpResponse.json(purchase);
    }),
  ];
}
