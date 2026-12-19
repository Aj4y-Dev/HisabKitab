/**
 * Invoices (incl. POS creation) — stateful mock routes backed by
 * business-dataset.ts. Phase 5.
 *
 * docs/backend-gaps.md gap #19/#21: CreateInvoiceDto has no `items` field
 * at all in the real Swagger spec, and Invoice has no amountPaid/due — both
 * are needed for a POS to exist, so the mock extends both and documents the
 * gap rather than pretending the generated types already cover this.
 */
import { http, HttpResponse } from "msw";
import { TENANT_API_BASE } from "./api-base";
import type { RequestHandler } from "msw";
import type { InvoiceItem } from "@/api/generated/models/invoiceItem";
import { getDataset, nextMockId, type BusinessDataset } from "./business-dataset";
import { getScenario } from "./scenario";
import {
  applySlowScenario,
  planLimitReachedError,
  rotatingError,
  validationError,
} from "./scenario-responses";
import { MOCK_AUTH_USER } from "./mock-session";
import { recordKhataEntry } from "./handlers-customers";
import { getBusinessInvoicePrefix } from "./handlers";
import type { SeedInvoice } from "./fixtures/business-seed";

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function withCustomer(dataset: BusinessDataset, invoice: SeedInvoice): SeedInvoice {
  return { ...invoice, customer: dataset.customers.find((c) => c.id === invoice.customerId) ?? null };
}

/**
 * Prefix comes from the business-settings page's saved `invoiceNumberPrefix`
 * (docs/backend-gaps.md gap #26), not a hardcoded "INV-" — existing seeded
 * invoices keep whatever prefix they were created with, since changing the
 * setting shouldn't rewrite history, only apply going forward.
 */
function nextInvoiceNumber(dataset: BusinessDataset, businessId: string): string {
  const prefix = getBusinessInvoicePrefix(businessId);
  const maxSeq = dataset.invoices.reduce((max, inv) => {
    const n = Number(inv.invoiceNumber.replace(/\D/g, ""));
    return Number.isFinite(n) ? Math.max(max, n) : max;
  }, 0);
  return `${prefix}${String(maxSeq + 1).padStart(5, "0")}`;
}

/**
 * Applies the stock + khata side effects of an invoice becoming ISSUED:
 * decrements stock and writes a SALE stock-transaction per line, and (for
 * a credit sale) writes the CREDIT_SALE khata entry plus an immediate
 * PAYMENT entry for whatever portion was paid at the till. Shared between
 * "create and issue immediately" (POST /invoices with status: ISSUED) and
 * the draft -> issued status transition.
 */
function applyIssueSideEffects(dataset: BusinessDataset, businessId: string, invoice: SeedInvoice): string[] {
  const warnings: string[] = [];
  for (const item of invoice.items) {
    const product = dataset.products.find((p) => p.id === item.productId);
    if (!product) continue;
    if (item.quantity > product.currentStock) {
      warnings.push(`${product.name}: only ${product.currentStock} in stock, sold ${item.quantity}.`);
    }
    const prevStock = product.currentStock;
    product.currentStock = Math.max(0, prevStock - item.quantity);
    dataset.stockTransactions.unshift({
      id: nextMockId("sxn"),
      businessId,
      productId: product.id,
      productName: product.name,
      type: "SALE",
      quantity: -item.quantity,
      prevStock,
      newStock: product.currentStock,
      reason: `Invoice sale — ${invoice.invoiceNumber}`,
      reference: invoice.id,
      performedBy: MOCK_AUTH_USER.fullName ?? "You",
      createdAt: new Date().toISOString(),
    });
  }

  if (invoice.customerId) {
    const customer = dataset.customers.find((c) => c.id === invoice.customerId);
    if (customer) customer.totalPurchases = round2(customer.totalPurchases + invoice.total);
  }

  if (invoice.paymentMethod === "CREDIT" && invoice.customerId) {
    recordKhataEntry(dataset, businessId, invoice.customerId, "CREDIT_SALE", invoice.total, invoice.id, `Credit sale — ${invoice.invoiceNumber}`);
    if (invoice.amountPaid > 0) {
      recordKhataEntry(dataset, businessId, invoice.customerId, "PAYMENT", -invoice.amountPaid, invoice.id, `Payment received at sale — ${invoice.invoiceNumber}`);
    }
  }
  return warnings;
}

/** Reverses stock + khata for a CANCELLED invoice — restocks every line and writes off any remaining (unpaid) credit balance. */
function applyCancelSideEffects(dataset: BusinessDataset, businessId: string, invoice: SeedInvoice): void {
  for (const item of invoice.items) {
    const product = dataset.products.find((p) => p.id === item.productId);
    if (!product) continue;
    const prevStock = product.currentStock;
    product.currentStock = prevStock + item.quantity;
    dataset.stockTransactions.unshift({
      id: nextMockId("sxn"),
      businessId,
      productId: product.id,
      productName: product.name,
      type: "RETURN",
      quantity: item.quantity,
      prevStock,
      newStock: product.currentStock,
      reason: `Invoice cancelled — ${invoice.invoiceNumber}`,
      reference: invoice.id,
      performedBy: MOCK_AUTH_USER.fullName ?? "You",
      createdAt: new Date().toISOString(),
    });
  }

  if (invoice.customerId) {
    const customer = dataset.customers.find((c) => c.id === invoice.customerId);
    if (customer) customer.totalPurchases = round2(customer.totalPurchases - invoice.total);
  }

  const remainingOwed = round2(invoice.total - invoice.amountPaid);
  if (invoice.paymentMethod === "CREDIT" && invoice.customerId && remainingOwed > 0) {
    recordKhataEntry(
      dataset,
      businessId,
      invoice.customerId,
      "ADJUSTMENT",
      -remainingOwed,
      invoice.id,
      `Invoice cancelled — ${invoice.invoiceNumber} (unpaid balance written off)`,
    );
  }
}

/** Applies a payment amount to an invoice and recomputes its status — called when a khata payment references this invoice. */
export function recalculateInvoicePaymentState(dataset: BusinessDataset, invoiceId: string, paidDelta: number): void {
  const invoice = dataset.invoices.find((i) => i.id === invoiceId);
  if (!invoice) return;
  invoice.amountPaid = round2(invoice.amountPaid + paidDelta);
  if (invoice.amountPaid >= invoice.total) invoice.status = "PAID";
  else if (invoice.amountPaid > 0) invoice.status = "PARTIALLY_PAID";
  else invoice.status = "ISSUED";
}

interface CreateInvoiceItemInput {
  productId: string;
  quantity: number;
  unitPrice?: number;
  discount?: number;
}

interface CreateInvoiceBody {
  customerId?: string;
  paymentMethod: SeedInvoice["paymentMethod"];
  invoiceDiscount?: number;
  notes?: string;
  status?: "DRAFT" | "ISSUED";
  items: CreateInvoiceItemInput[];
  cashReceivedNow?: number;
}

type BuildInvoiceResult = { ok: true; invoice: SeedInvoice } | { ok: false; error: string };

function buildInvoiceFromBody(
  dataset: BusinessDataset,
  businessId: string,
  body: CreateInvoiceBody,
): BuildInvoiceResult {
  if (!body.items?.length) return { ok: false, error: "Add at least one item to the sale." };
  if (body.paymentMethod === "CREDIT" && !body.customerId) {
    return { ok: false, error: "A customer is required for a credit sale." };
  }

  const items: InvoiceItem[] = [];
  for (const line of body.items) {
    const product = dataset.products.find((p) => p.id === line.productId);
    if (!product) return { ok: false, error: "One of the selected products no longer exists." };
    if (!line.quantity || line.quantity <= 0) return { ok: false, error: `Enter a quantity for ${product.name}.` };
    const unitPrice = line.unitPrice ?? product.sellingPrice;
    const discount = line.discount ?? 0;
    const lineTotal = round2(unitPrice * line.quantity - discount);
    items.push({
      id: nextMockId("iitem"),
      invoiceId: "",
      productId: product.id,
      product,
      quantity: line.quantity,
      unitPrice,
      discount,
      tax: round2(lineTotal * (product.taxRate / 100)),
      lineTotal,
    });
  }

  const subtotal = round2(items.reduce((s, it) => s + it.lineTotal, 0));
  const taxAmount = round2(items.reduce((s, it) => s + it.tax, 0));
  const invoiceDiscount = body.invoiceDiscount ?? 0;
  const total = round2(subtotal + taxAmount - invoiceDiscount);

  const status = body.status === "ISSUED" ? "ISSUED" : "DRAFT";
  const isCredit = body.paymentMethod === "CREDIT";
  const cashReceivedNow = isCredit ? Math.max(0, Math.min(body.cashReceivedNow ?? 0, total)) : total;
  const amountPaid = status === "ISSUED" ? cashReceivedNow : 0;

  const invoiceId = nextMockId("inv");
  const invoice: SeedInvoice = {
    id: invoiceId,
    businessId,
    customerId: body.customerId ?? null,
    customer: dataset.customers.find((c) => c.id === body.customerId) ?? null,
    invoiceNumber: nextInvoiceNumber(dataset, businessId),
    subtotal,
    taxAmount,
    discount: invoiceDiscount,
    total,
    paymentMethod: body.paymentMethod,
    status: status === "ISSUED" && isCredit ? (amountPaid >= total ? "PAID" : amountPaid > 0 ? "PARTIALLY_PAID" : "ISSUED") : status,
    notes: body.notes ?? "",
    createdBy: MOCK_AUTH_USER.fullName ?? "You",
    items: items.map((it) => ({ ...it, invoiceId })),
    createdAt: new Date().toISOString(),
    amountPaid,
  };
  return { ok: true, invoice };
}

function invoicesHandlers(): RequestHandler[] {
  return [
    http.get(`${TENANT_API_BASE}/businesses/:businessId/invoices`, async ({ params, request }) => {
      await applySlowScenario();
      const scenario = getScenario();
      if (scenario === "errors") return rotatingError("invoices-list");
      const dataset = getDataset(String(params.businessId));
      const url = new URL(request.url);
      const search = url.searchParams.get("search")?.toLowerCase().trim() ?? "";
      const status = url.searchParams.get("status");
      const paymentMethod = url.searchParams.get("paymentMethod");
      const customerId = url.searchParams.get("customerId");
      const from = url.searchParams.get("from");
      const to = url.searchParams.get("to");
      const page = Number(url.searchParams.get("page") ?? "1");
      const limit = Math.min(Number(url.searchParams.get("limit") ?? "25"), 200);

      let items = scenario === "empty" ? [] : [...dataset.invoices];
      if (search) {
        items = items.filter(
          (i) => i.invoiceNumber.toLowerCase().includes(search) || (i.customer?.name.toLowerCase().includes(search) ?? false),
        );
      }
      if (status) items = items.filter((i) => i.status === status);
      if (paymentMethod) items = items.filter((i) => i.paymentMethod === paymentMethod);
      if (customerId) items = items.filter((i) => i.customerId === customerId);
      if (from) items = items.filter((i) => i.createdAt >= from);
      if (to) items = items.filter((i) => i.createdAt <= to);

      const countable = items.filter((i) => i.status !== "CANCELLED" && i.status !== "DRAFT");
      const summary = {
        totalSales: round2(countable.reduce((s, i) => s + i.total, 0)),
        collected: round2(countable.reduce((s, i) => s + i.amountPaid, 0)),
        due: round2(countable.reduce((s, i) => s + (i.total - i.amountPaid), 0)),
      };

      const total = items.length;
      const start = (page - 1) * limit;
      return HttpResponse.json({
        data: items.slice(start, start + limit).map((i) => withCustomer(dataset, i)),
        meta: { page, limit, total },
        summary,
      });
    }),

    http.get(`${TENANT_API_BASE}/businesses/:businessId/invoices/:id`, async ({ params }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return rotatingError("invoice-one");
      const dataset = getDataset(String(params.businessId));
      const invoice = dataset.invoices.find((i) => i.id === params.id);
      if (!invoice) return HttpResponse.json({ statusCode: 404, message: "Invoice not found" }, { status: 404 });
      return HttpResponse.json(withCustomer(dataset, invoice));
    }),

    http.post(`${TENANT_API_BASE}/businesses/:businessId/invoices`, async ({ params, request }) => {
      await applySlowScenario();
      const scenario = getScenario();
      if (scenario === "errors") return validationError({ items: "Add at least one item to the sale." });
      if (scenario === "plan-limit") return planLimitReachedError("invoices", 20, 20);

      const businessId = String(params.businessId);
      const dataset = getDataset(businessId);
      const body = (await request.json().catch(() => ({}))) as CreateInvoiceBody;
      const result = buildInvoiceFromBody(dataset, businessId, body);
      if (!result.ok) return validationError({ items: result.error });

      const invoice = result.invoice;
      dataset.invoices.unshift(invoice);
      let warnings: string[] = [];
      if (invoice.status !== "DRAFT") warnings = applyIssueSideEffects(dataset, businessId, invoice);
      return HttpResponse.json({ ...withCustomer(dataset, invoice), warnings }, { status: 201 });
    }),

    http.patch(`${TENANT_API_BASE}/businesses/:businessId/invoices/:id/status`, async ({ params, request }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return validationError({ status: "Invalid status transition." });
      const businessId = String(params.businessId);
      const dataset = getDataset(businessId);
      const invoice = dataset.invoices.find((i) => i.id === params.id);
      if (!invoice) return HttpResponse.json({ statusCode: 404, message: "Invoice not found" }, { status: 404 });
      const body = (await request.json().catch(() => ({}))) as { status?: string; reason?: string };
      const nextStatus = body.status;

      if (invoice.status === "CANCELLED") {
        return validationError({ status: "This invoice is already cancelled." });
      }
      if (nextStatus === "CANCELLED") {
        applyCancelSideEffects(dataset, businessId, invoice);
        invoice.status = "CANCELLED";
        invoice.notes = body.reason ? `${invoice.notes} ${invoice.notes ? "— " : ""}Cancelled: ${body.reason}`.trim() : invoice.notes;
        return HttpResponse.json(withCustomer(dataset, invoice));
      }
      if (invoice.status === "DRAFT" && nextStatus === "ISSUED") {
        invoice.status = "ISSUED";
        applyIssueSideEffects(dataset, businessId, invoice);
        return HttpResponse.json(withCustomer(dataset, invoice));
      }
      return validationError({ status: "That status change isn't allowed from here." });
    }),
  ];
}

export function invoicesAndItemsHandlers(): RequestHandler[] {
  return [...invoicesHandlers()];
}
