/**
 * Global search (Ctrl/Cmd+K) — Phase 8 gap #35: neither
 * `GET /businesses/:id/search` nor `GET /families/:id/search` exist on
 * the real backend. Each groups results by record type plus two
 * workspace-agnostic groups (pages, quick actions) built from the same
 * nav config the sidebar uses, so "jump to a page" and "find a record"
 * are one command palette instead of two.
 *
 * Family search respects the same role-based privacy as every other
 * family resource (family-privacy.ts) — a child querying "bills" or
 * "income" gets nothing back, not a redacted row, because those
 * resources aren't searchable for a child at all (only members, their
 * own/shared savings goals, pages, and actions are).
 */
import { http, HttpResponse } from "msw";
import type { RequestHandler } from "msw";
import { TENANT_API_BASE } from "./api-base";
import { getDataset } from "./business-dataset";
import { getFamilyDataset } from "./family-dataset";
import { getFamilyViewer, isChildViewer, visibleBills, visibleSavingsGoals } from "./family-privacy";
import { getScenario } from "./scenario";
import { applySlowScenario, rotatingError } from "./scenario-responses";
import type { SearchResultGroup, SearchResults } from "@/api/manual-types";

function matches(q: string, ...fields: (string | null | undefined)[]): boolean {
  const needle = q.toLowerCase();
  return fields.some((f) => f?.toLowerCase().includes(needle));
}

function nonEmpty(groups: SearchResultGroup[]): SearchResultGroup[] {
  return groups.filter((g) => g.items.length > 0);
}

const BUSINESS_PAGES = [
  { label: "Overview", path: "" },
  { label: "Products", path: "/products" },
  { label: "Categories", path: "/categories" },
  { label: "Stock", path: "/stock" },
  { label: "Customers", path: "/customers" },
  { label: "Invoices", path: "/invoices" },
  { label: "Purchases", path: "/purchases" },
  { label: "Suppliers", path: "/suppliers" },
  { label: "Expenses", path: "/expenses" },
  { label: "Reports", path: "/reports" },
  { label: "Staff", path: "/staff" },
  { label: "Audit Log", path: "/audit-log" },
];

const BUSINESS_ACTIONS = [
  { label: "New sale", path: "/invoices/new" },
  { label: "Add product", path: "/products/new" },
  { label: "New purchase", path: "/purchases/new" },
];

const FAMILY_PAGES = [
  { label: "Overview", path: "" },
  { label: "Members", path: "/members" },
  { label: "Income", path: "/income" },
  { label: "Expenses", path: "/expenses" },
  { label: "Budgets", path: "/budgets" },
  { label: "Bills", path: "/bills" },
  { label: "Loans", path: "/loans" },
  { label: "Savings Goals", path: "/savings-goals" },
  { label: "Allowances", path: "/allowances" },
  { label: "Reports", path: "/reports" },
];

const FAMILY_ACTIONS = [{ label: "Add expense", path: "/expenses" }];

function businessSearch(businessId: string, q: string): SearchResults {
  const dataset = getDataset(businessId);
  const base = `/dashboard/b/${businessId}`;

  const groups: SearchResultGroup[] = [
    {
      type: "product", label: "Products",
      items: dataset.products
        .filter((p) => matches(q, p.name, p.sku, p.barcode))
        .slice(0, 6)
        .map((p) => ({ id: p.id, type: "product", title: p.name, subtitle: p.sku || null, href: `${base}/products/${p.id}` })),
    },
    {
      type: "customer", label: "Customers",
      items: dataset.customers
        .filter((c) => matches(q, c.name, c.phone, c.email))
        .slice(0, 6)
        .map((c) => ({ id: c.id, type: "customer", title: c.name, subtitle: c.phone || c.email || null, href: `${base}/customers/${c.id}` })),
    },
    {
      type: "invoice", label: "Invoices",
      items: dataset.invoices
        .filter((inv) => matches(q, inv.invoiceNumber, inv.customer?.name))
        .slice(0, 6)
        .map((inv) => ({ id: inv.id, type: "invoice", title: inv.invoiceNumber, subtitle: inv.customer?.name ?? null, href: `${base}/invoices/${inv.id}` })),
    },
    {
      type: "supplier", label: "Suppliers",
      items: dataset.suppliers
        .filter((s) => matches(q, s.name, s.company, s.phone))
        .slice(0, 6)
        .map((s) => ({ id: s.id, type: "supplier", title: s.name, subtitle: s.company || null, href: `${base}/suppliers/${s.id}` })),
    },
    {
      type: "purchase", label: "Purchases",
      items: dataset.purchases
        .filter((p) => matches(q, p.purchaseNumber, p.supplier?.name))
        .slice(0, 6)
        .map((p) => ({ id: p.id, type: "purchase", title: p.purchaseNumber, subtitle: p.supplier?.name ?? null, href: `${base}/purchases/${p.id}` })),
    },
    {
      type: "page", label: "Pages",
      items: BUSINESS_PAGES
        .filter((p) => matches(q, p.label))
        .map((p) => ({ id: `page-${p.path}`, type: "page", title: p.label, subtitle: null, href: `${base}${p.path}` })),
    },
    {
      type: "action", label: "Actions",
      items: BUSINESS_ACTIONS
        .filter((a) => matches(q, a.label))
        .map((a) => ({ id: `action-${a.path}`, type: "action", title: a.label, subtitle: null, href: `${base}${a.path}` })),
    },
  ];

  return { groups: nonEmpty(groups) };
}

function familySearch(familyId: string, q: string): SearchResults {
  const dataset = getFamilyDataset(familyId);
  const viewer = getFamilyViewer(dataset);
  const base = `/dashboard/f/${familyId}`;
  const child = isChildViewer(viewer);

  const groups: SearchResultGroup[] = [
    {
      type: "member", label: "Members",
      items: child
        ? []
        : dataset.members
            .filter((m) => matches(q, m.name, m.relationship))
            .slice(0, 6)
            .map((m) => ({ id: m.id, type: "member", title: m.name, subtitle: m.relationship || null, href: `${base}/members` })),
    },
    {
      type: "bill", label: "Bills",
      items: visibleBills(dataset.bills, viewer)
        .filter((b) => matches(q, b.name))
        .slice(0, 6)
        .map((b) => ({ id: b.id, type: "bill", title: b.name, subtitle: null, href: `${base}/bills` })),
    },
    {
      type: "goal", label: "Savings Goals",
      items: visibleSavingsGoals(dataset.savingsGoals, viewer)
        .filter((g) => matches(q, g.name, g.type))
        .slice(0, 6)
        .map((g) => ({ id: g.id, type: "goal", title: g.name, subtitle: g.type || null, href: `${base}/savings-goals/${g.id}` })),
    },
    {
      type: "page", label: "Pages",
      items: FAMILY_PAGES
        .filter((p) => (child ? p.label === "Overview" || p.label === "Savings Goals" || p.label === "Allowances" : true))
        .filter((p) => matches(q, p.label))
        .map((p) => ({ id: `page-${p.path}`, type: "page", title: p.label, subtitle: null, href: `${base}${p.path}` })),
    },
    {
      type: "action", label: "Actions",
      items: child
        ? []
        : FAMILY_ACTIONS.filter((a) => matches(q, a.label)).map((a) => ({ id: `action-${a.path}`, type: "action", title: a.label, subtitle: null, href: `${base}${a.path}` })),
    },
  ];

  return { groups: nonEmpty(groups) };
}

export function searchHandlers(): RequestHandler[] {
  return [
    http.get(`${TENANT_API_BASE}/businesses/:id/search`, async ({ params, request }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return rotatingError("business-search");
      const q = new URL(request.url).searchParams.get("q")?.trim() ?? "";
      if (!q) return HttpResponse.json({ groups: [] } satisfies SearchResults);
      return HttpResponse.json(businessSearch(String(params.id), q));
    }),
    http.get(`${TENANT_API_BASE}/families/:id/search`, async ({ params, request }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return rotatingError("family-search");
      const q = new URL(request.url).searchParams.get("q")?.trim() ?? "";
      if (!q) return HttpResponse.json({ groups: [] } satisfies SearchResults);
      return HttpResponse.json(familySearch(String(params.id), q));
    }),
  ];
}
