"use client";

import { useParams, useSearchParams } from "next/navigation";
import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useBusinessControllerFindOne } from "@/api/generated/businesses/businesses";
import { useCustomer } from "@/features/customers/hooks";
import { useKhataLedger } from "@/features/khata/hooks";
import { formatMoney } from "@/utils/format";
import { adToBs } from "@/utils/nepali-date";

const TYPE_LABEL: Record<string, string> = {
  CREDIT_SALE: "Credit sale",
  PAYMENT: "Payment received",
  REFUND: "Refund",
  ADJUSTMENT: "Adjustment",
};

export default function CustomerStatementPrintPage() {
  const { businessId, id } = useParams<{ businessId: string; id: string }>();
  const searchParams = useSearchParams();
  const from = searchParams.get("from") || undefined;
  const to = searchParams.get("to") || undefined;

  const { data: business } = useBusinessControllerFindOne(businessId);
  const { data: customer } = useCustomer(businessId, id);
  const { data: ledger } = useKhataLedger(businessId, id, { limit: 1000, from, to });

  if (!business || !customer || !ledger) {
    return <div className="p-10 text-center text-sm text-muted-foreground">Loading statement…</div>;
  }

  const closingBalance = ledger.data.length ? ledger.data[ledger.data.length - 1].balanceAfter : (ledger.openingBalance ?? customer.outstanding);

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
          <p className="text-sm">{business.contactNumber}</p>
          {business.panNumber && <p className="text-sm">PAN: {business.panNumber}</p>}
        </div>
        <div className="text-right">
          <h2 className="text-lg font-semibold">Statement of Account</h2>
          <p className="text-sm">
            {from ? new Date(from).toLocaleDateString("en-US", { day: "numeric", month: "short", year: "numeric" }) : "Account opening"}
            {" – "}
            {to ? new Date(to).toLocaleDateString("en-US", { day: "numeric", month: "short", year: "numeric" }) : "Today"}
          </p>
          <p className="text-xs text-black/60">Printed {new Date().toLocaleString("en-US")}</p>
        </div>
      </header>

      <section className="mt-4 flex items-center justify-between">
        <div>
          <p className="text-sm font-semibold">{customer.name}</p>
          <p className="text-sm">{customer.phone}</p>
          {customer.address && <p className="text-sm">{customer.address}</p>}
        </div>
        <div className="text-right">
          <p className="text-xs text-black/60">Outstanding balance</p>
          <p className="text-lg font-bold">{formatMoney(customer.outstanding)}</p>
        </div>
      </section>

      <table className="mt-6 w-full border-collapse text-sm">
        <thead>
          <tr className="border-b-2 border-black/80 text-left">
            <th className="py-1.5 pr-2">Date</th>
            <th className="py-1.5 pr-2">Description</th>
            <th className="py-1.5 pr-2 text-right">Debit</th>
            <th className="py-1.5 pr-2 text-right">Credit</th>
            <th className="py-1.5 text-right">Balance</th>
          </tr>
        </thead>
        <tbody>
          {ledger.openingBalance !== undefined && (
            <tr className="border-b border-black/20 italic">
              <td className="py-1.5" colSpan={4}>Opening balance</td>
              <td className="py-1.5 text-right tabular-nums">{formatMoney(ledger.openingBalance)}</td>
            </tr>
          )}
          {ledger.data.map((entry) => (
            <tr key={entry.id} className="border-b border-black/10 align-top">
              <td className="py-1.5 pr-2 whitespace-nowrap">
                {new Date(entry.createdAt).toLocaleDateString("en-US", { day: "numeric", month: "short", year: "numeric" })}
                <br />
                <span className="text-xs text-black/60">{adToBs(new Date(entry.createdAt)).format("YYYY MMM D")}</span>
              </td>
              <td className="py-1.5 pr-2">
                {TYPE_LABEL[entry.type] ?? entry.type}
                {entry.notes && <><br /><span className="text-xs text-black/60">{entry.notes}</span></>}
              </td>
              <td className="py-1.5 pr-2 text-right tabular-nums">{entry.amount > 0 ? formatMoney(entry.amount) : ""}</td>
              <td className="py-1.5 pr-2 text-right tabular-nums">{entry.amount < 0 ? formatMoney(-entry.amount) : ""}</td>
              <td className="py-1.5 text-right font-medium tabular-nums">{formatMoney(entry.balanceAfter)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="border-t-2 border-black/80 font-semibold">
            <td className="py-2" colSpan={4}>Closing balance</td>
            <td className="py-2 text-right tabular-nums">{formatMoney(closingBalance)}</td>
          </tr>
        </tfoot>
      </table>

      <footer className="mt-10 flex items-center justify-between text-xs text-black/60 print:fixed print:bottom-4 print:left-0 print:right-0">
        <span>Generated by HisabKitab</span>
        <span>Share via WhatsApp — coming soon</span>
      </footer>
    </main>
  );
}
