/**
 * Suppliers — full CRUD + ledger + manual adjustment, matching the real
 * contracts confirmed in docs/backend-gaps.md gap #4 (ledger) and the
 * generated `suppliers.ts` client (create/list/one/update/delete/
 * adjustment, all real). Stateful against business-dataset.ts, same
 * pattern as handlers-customers.ts.
 */
import { http, HttpResponse } from "msw";
import { TENANT_API_BASE } from "./api-base";
import type { RequestHandler } from "msw";
import type { Supplier } from "@/api/generated/models/supplier";
import { getDataset, nextMockId, type BusinessDataset } from "./business-dataset";
import { getScenario } from "./scenario";
import { applySlowScenario, conflictError, rotatingError, validationError } from "./scenario-responses";
import type { SeedSupplierLedgerEntry } from "./fixtures/business-seed";

function supplierHasPurchaseHistory(dataset: BusinessDataset, supplierId: string): boolean {
  return dataset.purchases.some((p) => p.supplierId === supplierId);
}

/** Recomputes `outstanding` from the supplier's own ledger — same rule applySupplierAggregates seeds with. */
function recalculateSupplierOutstanding(dataset: BusinessDataset, supplierId: string): void {
  const supplier = dataset.suppliers.find((s) => s.id === supplierId);
  if (!supplier) return;
  const ownEntries = dataset.supplierLedgerEntries.filter((e) => e.supplierId === supplierId);
  const lastEntry = ownEntries[ownEntries.length - 1];
  supplier.outstanding = lastEntry ? Math.max(0, lastEntry.runningBalance) : 0;
}

/** Appends a ledger row for `supplierId` and returns the new running balance — shared by the purchase-received/payment/adjustment handlers. */
export function recordSupplierLedgerEntry(
  dataset: BusinessDataset,
  businessId: string,
  supplierId: string,
  type: SeedSupplierLedgerEntry["type"],
  debit: number,
  credit: number,
  reference: string,
): SeedSupplierLedgerEntry {
  const ownEntries = dataset.supplierLedgerEntries.filter((e) => e.supplierId === supplierId);
  const balanceBefore = ownEntries[ownEntries.length - 1]?.runningBalance ?? 0;
  const runningBalance = Math.round((balanceBefore + debit - credit) * 100) / 100;
  const entry: SeedSupplierLedgerEntry = {
    id: nextMockId("supledger"),
    businessId,
    supplierId,
    date: new Date().toISOString(),
    type,
    reference,
    debit,
    credit,
    runningBalance,
  };
  dataset.supplierLedgerEntries.push(entry);
  recalculateSupplierOutstanding(dataset, supplierId);
  return entry;
}

export function suppliersHandlers(): RequestHandler[] {
  return [
    http.get(`${TENANT_API_BASE}/businesses/:businessId/suppliers`, async ({ params, request }) => {
      await applySlowScenario();
      const scenario = getScenario();
      if (scenario === "errors") return rotatingError("suppliers-list");
      const dataset = getDataset(String(params.businessId));
      const url = new URL(request.url);
      const search = url.searchParams.get("search")?.toLowerCase().trim() ?? "";
      const status = url.searchParams.get("status");
      const hasPayable = url.searchParams.get("hasPayable");
      const sortField = url.searchParams.get("sortField") ?? "outstanding";
      const sortDir = url.searchParams.get("sortDir") === "asc" ? "asc" : "desc";
      const page = Number(url.searchParams.get("page") ?? "1");
      const limit = Math.min(Number(url.searchParams.get("limit") ?? "25"), 100);

      let items = scenario === "empty" ? [] : [...dataset.suppliers];
      if (search) {
        items = items.filter(
          (s) =>
            s.name.toLowerCase().includes(search) ||
            s.company.toLowerCase().includes(search) ||
            s.phone.includes(search),
        );
      }
      if (status) items = items.filter((s) => s.status === status);
      if (hasPayable === "true") items = items.filter((s) => s.outstanding > 0);

      items.sort((a, b) => {
        let cmp: number;
        if (sortField === "name") cmp = a.name.localeCompare(b.name);
        else cmp = a.outstanding - b.outstanding;
        return sortDir === "asc" ? cmp : -cmp;
      });

      const total = items.length;
      const start = (page - 1) * limit;
      return HttpResponse.json({ data: items.slice(start, start + limit), meta: { page, limit, total } });
    }),

    http.get(`${TENANT_API_BASE}/businesses/:businessId/suppliers/:id`, async ({ params }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return rotatingError("supplier-one");
      const dataset = getDataset(String(params.businessId));
      const supplier = dataset.suppliers.find((s) => s.id === params.id);
      if (!supplier) return HttpResponse.json({ statusCode: 404, message: "Supplier not found" }, { status: 404 });
      return HttpResponse.json(supplier);
    }),

    http.post(`${TENANT_API_BASE}/businesses/:businessId/suppliers`, async ({ params, request }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return validationError({ name: "Enter a supplier name." });
      const businessId = String(params.businessId);
      const dataset = getDataset(businessId);
      const body = (await request.json().catch(() => ({}))) as Partial<Supplier>;
      if (!body.name?.trim()) return validationError({ name: "Enter a supplier name." });
      if (body.phone && dataset.suppliers.some((s) => s.phone === body.phone)) {
        return conflictError("A supplier with this phone number already exists.", {
          phone: "This phone number is already in use.",
        });
      }
      const supplier: Supplier = {
        id: nextMockId("supp"),
        businessId,
        name: body.name.trim(),
        company: body.company ?? "",
        phone: body.phone ?? "",
        email: body.email ?? "",
        address: body.address ?? "",
        pan: body.pan ?? "",
        outstanding: 0,
        status: body.status ?? "ACTIVE",
      };
      dataset.suppliers.push(supplier);
      return HttpResponse.json(supplier, { status: 201 });
    }),

    http.patch(`${TENANT_API_BASE}/businesses/:businessId/suppliers/:id`, async ({ params, request }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return validationError({ name: "Enter a supplier name." });
      const dataset = getDataset(String(params.businessId));
      const supplier = dataset.suppliers.find((s) => s.id === params.id);
      if (!supplier) return HttpResponse.json({ statusCode: 404, message: "Supplier not found" }, { status: 404 });
      const body = (await request.json().catch(() => ({}))) as Partial<Supplier>;
      if (
        body.phone &&
        body.phone !== supplier.phone &&
        dataset.suppliers.some((s) => s.phone === body.phone && s.id !== supplier.id)
      ) {
        return conflictError("A supplier with this phone number already exists.", {
          phone: "This phone number is already in use.",
        });
      }
      Object.assign(supplier, body, { outstanding: supplier.outstanding });
      return HttpResponse.json(supplier);
    }),

    http.delete(`${TENANT_API_BASE}/businesses/:businessId/suppliers/:id`, async ({ params }) => {
      await applySlowScenario();
      const dataset = getDataset(String(params.businessId));
      const idx = dataset.suppliers.findIndex((s) => s.id === params.id);
      if (idx === -1) return HttpResponse.json({ statusCode: 404, message: "Supplier not found" }, { status: 404 });
      if (supplierHasPurchaseHistory(dataset, dataset.suppliers[idx].id)) {
        return conflictError("This supplier has purchase history and can't be deleted — deactivate it instead.");
      }
      dataset.suppliers.splice(idx, 1);
      return HttpResponse.json({ message: "Supplier deleted." });
    }),

    http.post(`${TENANT_API_BASE}/businesses/:businessId/suppliers/:id/adjustment`, async ({ params, request }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return validationError({ reason: "A reason is required." });
      const businessId = String(params.businessId);
      const dataset = getDataset(businessId);
      const supplierId = String(params.id);
      const supplier = dataset.suppliers.find((s) => s.id === supplierId);
      if (!supplier) return HttpResponse.json({ statusCode: 404, message: "Supplier not found" }, { status: 404 });
      const body = (await request.json().catch(() => ({}))) as { amount?: number; reason?: string };
      const amount = Number(body.amount ?? 0);
      if (!amount) return validationError({ amount: "Enter a non-zero amount." });
      if (!body.reason?.trim()) return validationError({ reason: "A reason is required." });

      if (amount > 0) {
        recordSupplierLedgerEntry(dataset, businessId, supplierId, "adjustment", amount, 0, body.reason);
      } else {
        recordSupplierLedgerEntry(dataset, businessId, supplierId, "adjustment", 0, -amount, body.reason);
      }
      return HttpResponse.json({ message: "Adjustment recorded." });
    }),

    // docs/backend-gaps.md gap #4 — real contract, not in the generated client yet.
    http.get(`${TENANT_API_BASE}/businesses/:businessId/suppliers/:supplierId/ledger`, async ({ params, request }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return rotatingError("supplier-ledger");
      const dataset = getDataset(String(params.businessId));
      const supplierId = String(params.supplierId);
      const url = new URL(request.url);
      const type = url.searchParams.get("type");
      const from = url.searchParams.get("from");
      const to = url.searchParams.get("to");
      const page = Number(url.searchParams.get("page") ?? "1");
      const limit = Math.min(Number(url.searchParams.get("limit") ?? "20"), 100);

      let items = dataset.supplierLedgerEntries
        .filter((e) => e.supplierId === supplierId)
        .sort((a, b) => a.date.localeCompare(b.date));

      let openingBalance: number | undefined;
      if (from) {
        const beforeRange = items.filter((e) => e.date < from);
        openingBalance = beforeRange[beforeRange.length - 1]?.runningBalance ?? 0;
        items = items.filter((e) => e.date >= from);
      }
      if (to) items = items.filter((e) => e.date <= to);
      if (type) items = items.filter((e) => e.type === type);

      items = [...items].reverse(); // newest first for display, matching the khata ledger convention
      const total = items.length;
      const start = (page - 1) * limit;
      return HttpResponse.json({
        data: items.slice(start, start + limit),
        meta: { page, limit, total },
        ...(openingBalance !== undefined ? { openingBalance } : {}),
      });
    }),
  ];
}
