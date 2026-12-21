"use client";

import { useParams, useSearchParams } from "next/navigation";
import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useBusinessControllerFindOne } from "@/api/generated/businesses/businesses";
import { useReportsSummary } from "@/features/reports/hooks";
import { formatMoney } from "@/utils/format";

const TAB_TITLE: Record<string, string> = {
  sales: "Sales Report",
  products: "Product Performance",
  profit: "Profit Estimate",
  costs: "Cost & Margin Report",
  expenses: "Expenses by Category",
  receivables: "Receivables Aging",
  payables: "Payables by Supplier",
};

function Table({ columns, rows }: { columns: string[]; rows: (string | number)[][] }) {
  return (
    <table className="mt-4 w-full border-collapse text-sm">
      <thead>
        <tr className="border-b-2 border-black/80 text-left">
          {columns.map((c, i) => (
            <th key={c} className={`py-1.5 pr-2 ${i > 0 ? "text-right" : ""}`}>{c}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row, i) => (
          <tr key={i} className="border-b border-black/10">
            {row.map((cell, j) => (
              <td key={j} className={`py-1.5 pr-2 tabular-nums ${j > 0 ? "text-right" : ""}`}>{cell}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export default function ReportPrintPage() {
  const { businessId, tab } = useParams<{ businessId: string; tab: string }>();
  const searchParams = useSearchParams();
  const from = searchParams.get("from") || undefined;
  const to = searchParams.get("to") || undefined;

  const { data: business } = useBusinessControllerFindOne(businessId);
  const { data } = useReportsSummary(businessId, { from, to });

  if (!business || !data) {
    return <div className="p-10 text-center text-sm text-muted-foreground">Loading report…</div>;
  }

  let content: React.ReactNode = null;
  if (tab === "sales") {
    content = <Table columns={["Date", "Cash/digital", "Credit", "Total"]} rows={data.sales.daily.map((d) => [d.date, formatMoney(d.cash), formatMoney(d.credit), formatMoney(d.total)])} />;
  } else if (tab === "products") {
    content = <Table columns={["Product", "Units sold", "Revenue"]} rows={data.products.map((p) => [p.name, p.unitsSold, formatMoney(p.revenue)])} />;
  } else if (tab === "profit") {
    content = (
      <Table
        columns={["Metric", "Amount"]}
        rows={[
          ["Revenue", formatMoney(data.profitEstimate.revenue)],
          ["Cost of goods", formatMoney(data.profitEstimate.costOfGoods)],
          ["Expenses", formatMoney(data.profitEstimate.expenses)],
          ["Estimated profit", formatMoney(data.profitEstimate.estimatedProfit)],
        ]}
      />
    );
  } else if (tab === "costs") {
    content = <Table columns={["Product", "Average cost", "Selling price", "Margin"]} rows={data.costs.map((c) => [c.name, formatMoney(c.averageCost), formatMoney(c.currentSellingPrice), `${c.marginPercent}%`])} />;
  } else if (tab === "expenses") {
    content = <Table columns={["Category", "Total"]} rows={data.expensesByCategory.map((c) => [c.category, formatMoney(c.total)])} />;
  } else if (tab === "receivables") {
    content = (
      <Table
        columns={["Customer", "0-30 days", "31-60 days", "61-90 days", "90+ days", "Outstanding"]}
        rows={data.receivablesAging.map((r) => [r.customerName, formatMoney(r.bucket0to30), formatMoney(r.bucket31to60), formatMoney(r.bucket61to90), formatMoney(r.bucket90Plus), formatMoney(r.outstanding)])}
      />
    );
  } else if (tab === "payables") {
    content = <Table columns={["Supplier", "Outstanding"]} rows={data.payablesBySupplier.map((p) => [p.supplierName, formatMoney(p.outstanding)])} />;
  }

  return (
    <main className="mx-auto max-w-[210mm] bg-white p-10 text-black print:p-0">
      <style>{"@page { size: A4; margin: 15mm; }"}</style>

      <div className="mb-6 flex items-center justify-end print:hidden">
        <Button onClick={() => window.print()}>
          <Printer size={16} />
          Print
        </Button>
      </div>

      <header className="flex items-start justify-between border-b border-black/20 pb-4">
        <div>
          <h1 className="text-xl font-bold">{business.name}</h1>
          <p className="text-sm">{business.address}</p>
        </div>
        <div className="text-right">
          <h2 className="text-lg font-semibold">{TAB_TITLE[tab] ?? "Report"}</h2>
          <p className="text-sm">
            {from ? new Date(from).toLocaleDateString("en-US", { day: "numeric", month: "short", year: "numeric" }) : "—"}
            {" – "}
            {to ? new Date(to).toLocaleDateString("en-US", { day: "numeric", month: "short", year: "numeric" }) : "Today"}
          </p>
          <p className="text-xs text-black/60">Printed {new Date().toLocaleString("en-US")}</p>
        </div>
      </header>

      {content}

      <footer className="mt-10 flex items-center justify-between text-xs text-black/60 print:fixed print:bottom-4 print:left-0 print:right-0">
        <span>Generated by HisabKitab</span>
      </footer>
    </main>
  );
}
