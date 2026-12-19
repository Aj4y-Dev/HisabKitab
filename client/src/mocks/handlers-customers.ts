/**
 * Customers + khata ledger — stateful mock routes backed by
 * business-dataset.ts, same pattern as handlers-business.ts for
 * products/categories/stock. Phase 5.
 */
import { http, HttpResponse } from "msw";
import { TENANT_API_BASE } from "./api-base";
import type { RequestHandler } from "msw";
import type { Customer } from "@/api/generated/models/customer";
import type { KhataEntry } from "@/api/generated/models/khataEntry";
import type { KhataEntryType } from "@/api/generated/models/khataEntryType";
import { getDataset, nextMockId, type BusinessDataset } from "./business-dataset";
import { getScenario } from "./scenario";
import {
  applySlowScenario,
  conflictError,
  rotatingError,
  validationError,
} from "./scenario-responses";
import { recalculateInvoicePaymentState } from "./handlers-invoices";

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/** Most recent invoice or khata activity for this customer — not a real Customer field (docs/backend-gaps.md gap #20). */
function lastActivityAt(dataset: BusinessDataset, customerId: string): string | null {
  const dates = [
    ...dataset.invoices.filter((i) => i.customerId === customerId).map((i) => i.createdAt),
    ...dataset.khataEntries.filter((e) => e.customerId === customerId).map((e) => e.createdAt),
  ];
  return dates.length ? dates.reduce((a, b) => (a > b ? a : b)) : null;
}

function withCustomerMeta(dataset: BusinessDataset, customer: Customer): Customer & { lastActivityAt: string | null } {
  return { ...customer, lastActivityAt: lastActivityAt(dataset, customer.id) };
}

function customerHasHistory(dataset: BusinessDataset, customerId: string): boolean {
  return (
    dataset.invoices.some((i) => i.customerId === customerId) ||
    dataset.khataEntries.some((e) => e.customerId === customerId)
  );
}

/**
 * Appends one khata entry for `customerId`, computing `balanceAfter` from
 * whatever the customer's current running balance is, and keeps
 * `customer.outstanding` in sync — the one place both the standalone khata
 * endpoints below and invoice issuance/cancellation (handlers-invoices.ts)
 * touch the ledger, so the two can never drift apart.
 */
export function recordKhataEntry(
  dataset: BusinessDataset,
  businessId: string,
  customerId: string,
  type: KhataEntryType,
  signedAmount: number,
  referenceId: string | null,
  notes: string,
): KhataEntry {
  const customer = dataset.customers.find((c) => c.id === customerId);
  const priorBalance = customer?.outstanding ?? 0;
  const balanceAfter = round2(priorBalance + signedAmount);
  const entry: KhataEntry = {
    id: nextMockId("khata"),
    businessId,
    customerId,
    type,
    amount: signedAmount,
    balanceAfter,
    referenceId,
    notes,
    createdAt: new Date().toISOString(),
  };
  dataset.khataEntries.push(entry);
  if (customer) {
    customer.outstanding = Math.max(0, balanceAfter);
    if (type === "CREDIT_SALE") customer.totalCredit = round2(customer.totalCredit + signedAmount);
    if (type === "PAYMENT" || type === "REFUND") customer.totalPayments = round2(customer.totalPayments + Math.abs(signedAmount));
  }
  return entry;
}

function customersHandlers(): RequestHandler[] {
  return [
    // Plain array, not {data, meta} — docs/backend-gaps.md gap #12.
    http.get(`${TENANT_API_BASE}/businesses/:businessId/customers`, async ({ params }) => {
      await applySlowScenario();
      const scenario = getScenario();
      if (scenario === "errors") return rotatingError("customers-list");
      const dataset = getDataset(String(params.businessId));
      if (scenario === "empty") return HttpResponse.json([]);
      return HttpResponse.json(dataset.customers.map((c) => withCustomerMeta(dataset, c)));
    }),

    http.get(`${TENANT_API_BASE}/businesses/:businessId/customers/:id`, async ({ params }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return rotatingError("customer-one");
      const dataset = getDataset(String(params.businessId));
      const customer = dataset.customers.find((c) => c.id === params.id);
      if (!customer) return HttpResponse.json({ statusCode: 404, message: "Customer not found" }, { status: 404 });
      return HttpResponse.json(withCustomerMeta(dataset, customer));
    }),

    http.post(`${TENANT_API_BASE}/businesses/:businessId/customers`, async ({ params, request }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return validationError({ name: "Enter a customer name." });
      const businessId = String(params.businessId);
      const dataset = getDataset(businessId);
      const body = (await request.json().catch(() => ({}))) as {
        name?: string; phone?: string; email?: string; address?: string; pan?: string; notes?: string;
      };
      if (!body.name?.trim()) return validationError({ name: "Enter a customer name." });
      if (body.phone && dataset.customers.some((c) => c.phone === body.phone)) {
        return conflictError("A customer with this phone number already exists.", {
          phone: "This phone number is already in use.",
        });
      }
      const customer: Customer = {
        id: nextMockId("cust"),
        businessId,
        name: body.name.trim(),
        phone: body.phone ?? "",
        email: body.email ?? "",
        address: body.address ?? "",
        pan: body.pan ?? "",
        notes: body.notes ?? "",
        totalPurchases: 0,
        totalCredit: 0,
        totalPayments: 0,
        outstanding: 0,
        createdAt: new Date().toISOString(),
      };
      dataset.customers.push(customer);
      return HttpResponse.json(customer, { status: 201 });
    }),

    http.patch(`${TENANT_API_BASE}/businesses/:businessId/customers/:id`, async ({ params, request }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return validationError({ name: "Enter a customer name." });
      const dataset = getDataset(String(params.businessId));
      const customer = dataset.customers.find((c) => c.id === params.id);
      if (!customer) return HttpResponse.json({ statusCode: 404, message: "Customer not found" }, { status: 404 });
      const body = (await request.json().catch(() => ({}))) as Partial<Customer>;
      if (body.phone && body.phone !== customer.phone && dataset.customers.some((c) => c.phone === body.phone && c.id !== customer.id)) {
        return conflictError("A customer with this phone number already exists.", {
          phone: "This phone number is already in use.",
        });
      }
      Object.assign(customer, body);
      return HttpResponse.json(withCustomerMeta(dataset, customer));
    }),

    http.delete(`${TENANT_API_BASE}/businesses/:businessId/customers/:id`, async ({ params }) => {
      await applySlowScenario();
      const dataset = getDataset(String(params.businessId));
      const idx = dataset.customers.findIndex((c) => c.id === params.id);
      if (idx === -1) return HttpResponse.json({ statusCode: 404, message: "Customer not found" }, { status: 404 });
      if (customerHasHistory(dataset, dataset.customers[idx].id)) {
        return conflictError("This customer has invoices or khata history and can't be deleted.");
      }
      dataset.customers.splice(idx, 1);
      return HttpResponse.json({ message: "Customer deleted." });
    }),
  ];
}

function khataHandlers(): RequestHandler[] {
  return [
    http.get(`${TENANT_API_BASE}/businesses/:businessId/customers/:customerId/khata`, async ({ params, request }) => {
      await applySlowScenario();
      const scenario = getScenario();
      if (scenario === "errors") return rotatingError("khata-list");
      const dataset = getDataset(String(params.businessId));
      const url = new URL(request.url);
      const type = url.searchParams.get("type");
      const from = url.searchParams.get("from");
      const to = url.searchParams.get("to");
      const page = Number(url.searchParams.get("page") ?? "1");
      const limit = Math.min(Number(url.searchParams.get("limit") ?? "25"), 100);

      let items = scenario === "empty"
        ? []
        : dataset.khataEntries.filter((e) => e.customerId === params.customerId);
      let openingBalance: number | undefined;
      if (from) {
        const before = items.filter((e) => e.createdAt < from);
        openingBalance = before.length ? before[before.length - 1].balanceAfter : 0;
        items = items.filter((e) => e.createdAt >= from);
      }
      if (to) items = items.filter((e) => e.createdAt <= to);
      if (type) items = items.filter((e) => e.type === type);

      const total = items.length;
      const start = (page - 1) * limit;
      return HttpResponse.json({
        data: items.slice(start, start + limit),
        meta: { page, limit, total },
        openingBalance,
      });
    }),

    http.post(`${TENANT_API_BASE}/businesses/:businessId/customers/:customerId/khata/credit-sale`, async ({ params, request }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return validationError({ amount: "Enter an amount greater than 0." });
      const dataset = getDataset(String(params.businessId));
      const body = (await request.json().catch(() => ({}))) as { amount?: number; referenceId?: string; notes?: string };
      if (!body.amount || body.amount <= 0) return validationError({ amount: "Enter an amount greater than 0." });
      const entry = recordKhataEntry(dataset, String(params.businessId), String(params.customerId), "CREDIT_SALE", body.amount, body.referenceId ?? null, body.notes ?? "Credit sale");
      return HttpResponse.json(entry, { status: 201 });
    }),

    http.post(`${TENANT_API_BASE}/businesses/:businessId/customers/:customerId/khata/payment`, async ({ params, request }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return validationError({ amount: "Enter an amount greater than 0." });
      const dataset = getDataset(String(params.businessId));
      const customer = dataset.customers.find((c) => c.id === params.customerId);
      if (!customer) return HttpResponse.json({ statusCode: 404, message: "Customer not found" }, { status: 404 });
      const body = (await request.json().catch(() => ({}))) as { amount?: number; referenceId?: string; notes?: string };
      if (!body.amount || body.amount <= 0) return validationError({ amount: "Enter an amount greater than 0." });
      if (body.amount > customer.outstanding) {
        return validationError({ amount: `Can't exceed the outstanding balance of ${customer.outstanding}.` });
      }
      const entry = recordKhataEntry(dataset, String(params.businessId), customer.id, "PAYMENT", -body.amount, body.referenceId ?? null, body.notes ?? "Payment received");
      if (body.referenceId) recalculateInvoicePaymentState(dataset, body.referenceId, body.amount);
      return HttpResponse.json(entry, { status: 201 });
    }),

    http.post(`${TENANT_API_BASE}/businesses/:businessId/customers/:customerId/khata/refund`, async ({ params, request }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return validationError({ amount: "Enter an amount greater than 0." });
      const dataset = getDataset(String(params.businessId));
      const body = (await request.json().catch(() => ({}))) as { amount?: number; referenceId?: string; notes?: string };
      if (!body.amount || body.amount <= 0) return validationError({ amount: "Enter an amount greater than 0." });
      if (!body.notes?.trim()) return validationError({ notes: "A reason is required." });
      const entry = recordKhataEntry(dataset, String(params.businessId), String(params.customerId), "REFUND", -body.amount, body.referenceId ?? null, body.notes);
      return HttpResponse.json(entry, { status: 201 });
    }),

    http.post(`${TENANT_API_BASE}/businesses/:businessId/customers/:customerId/khata/adjustment`, async ({ params, request }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return validationError({ notes: "A reason is required." });
      const dataset = getDataset(String(params.businessId));
      const body = (await request.json().catch(() => ({}))) as { amount?: number; notes?: string };
      if (!body.amount) return validationError({ amount: "Enter a non-zero amount." });
      if (!body.notes?.trim()) return validationError({ notes: "A reason is required." });
      const entry = recordKhataEntry(dataset, String(params.businessId), String(params.customerId), "ADJUSTMENT", body.amount, null, body.notes);
      return HttpResponse.json(entry, { status: 201 });
    }),
  ];
}

export function customersAndKhataHandlers(): RequestHandler[] {
  return [...customersHandlers(), ...khataHandlers()];
}
