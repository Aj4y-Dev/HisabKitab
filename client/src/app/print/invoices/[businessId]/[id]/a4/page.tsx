"use client";

import { useParams } from "next/navigation";
import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useBusinessControllerFindOne } from "@/api/generated/businesses/businesses";
import { useInvoice } from "@/features/invoices/hooks";
import { formatMoney } from "@/utils/format";
import { adToBs } from "@/utils/nepali-date";
import { amountInWords } from "@/utils/number-to-words";
import type { Business } from "@/api/generated/models/business";
import type { BusinessSettingsExtra } from "@/api/manual-types";

const PAYMENT_METHOD_LABEL: Record<string, string> = {
  CASH: "Cash",
  CREDIT: "Credit (Khata)",
  BANK_TRANSFER: "Bank Transfer",
  CARD: "Card",
  ESEWA: "eSewa",
  KHALTI: "Khalti",
};

export default function InvoiceA4PrintPage() {
  const { businessId, id } = useParams<{ businessId: string; id: string }>();
  const { data: business } = useBusinessControllerFindOne(businessId);
  const { data: invoice } = useInvoice(businessId, id);

  if (!business || !invoice) {
    return <div className="p-10 text-center text-sm text-muted-foreground">Loading invoice…</div>;
  }

  const businessExtra = business as unknown as Business & BusinessSettingsExtra;
  const isVatRegistered = businessExtra.vatRegistered ?? !!business.vatNumber;
  const createdDate = new Date(invoice.createdAt);
  const taxableAmount = invoice.subtotal - invoice.discount;

  return (
    <main className="mx-auto max-w-[210mm] bg-white p-10 text-black print:p-0">
      <style>{"@page { size: A4; margin: 15mm; }"}</style>

      <div className="mb-6 flex items-center justify-end print:hidden">
        <Button onClick={() => window.print()}>
          <Printer size={16} />
          Print
        </Button>
      </div>

      <header className="flex items-start justify-between border-b-2 border-black/80 pb-4">
        <div className="flex items-start gap-3">
          {business.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={business.logoUrl} alt="" className="h-14 w-14 rounded object-contain" />
          ) : (
            <div className="flex h-14 w-14 items-center justify-center rounded border border-dashed border-black/30 text-[10px] text-black/40">
              LOGO
            </div>
          )}
          <div>
            <h1 className="text-xl font-bold">{business.name}</h1>
            <p className="text-sm">{business.address}</p>
            <p className="text-sm">{business.contactNumber}</p>
            {business.panNumber && <p className="text-sm">PAN: {business.panNumber}</p>}
            {business.vatNumber && <p className="text-sm">VAT: {business.vatNumber}</p>}
          </div>
        </div>
        <div className="text-right">
          <h2 className="text-lg font-semibold uppercase">{isVatRegistered ? "Tax Invoice" : "Invoice"}</h2>
          <p className="text-sm font-medium">{invoice.invoiceNumber}</p>
          <p className="text-sm">{createdDate.toLocaleDateString("en-US", { day: "numeric", month: "short", year: "numeric" })}</p>
          {(businessExtra.showBsDateOnInvoices ?? true) && (
            <p className="text-xs text-black/60">{adToBs(createdDate).format("YYYY MMMM D")} BS</p>
          )}
        </div>
      </header>

      <section className="mt-4">
        <p className="text-xs uppercase text-black/50">Billed to</p>
        <p className="text-sm font-semibold">{invoice.customer?.name ?? "Walk-in customer"}</p>
        {invoice.customer?.address && <p className="text-sm">{invoice.customer.address}</p>}
        {invoice.customer?.pan && <p className="text-sm">PAN: {invoice.customer.pan}</p>}
      </section>

      <table className="mt-6 w-full border-collapse text-sm">
        <thead>
          <tr className="border-b-2 border-black/80 text-left">
            <th className="py-1.5 pr-2">S.N.</th>
            <th className="py-1.5 pr-2">Description</th>
            <th className="py-1.5 pr-2 text-right">Qty</th>
            <th className="py-1.5 pr-2">Unit</th>
            <th className="py-1.5 pr-2 text-right">Rate</th>
            <th className="py-1.5 pr-2 text-right">Discount</th>
            <th className="py-1.5 text-right">Amount</th>
          </tr>
        </thead>
        <tbody>
          {invoice.items.map((item, i) => (
            <tr key={item.id} className="border-b border-black/10">
              <td className="py-1.5 pr-2 align-top">{i + 1}</td>
              <td className="py-1.5 pr-2 align-top">{item.product?.name ?? "Product"}</td>
              <td className="py-1.5 pr-2 text-right align-top tabular-nums">{item.quantity}</td>
              <td className="py-1.5 pr-2 align-top">{item.product?.unit ?? ""}</td>
              <td className="py-1.5 pr-2 text-right align-top tabular-nums">{formatMoney(item.unitPrice)}</td>
              <td className="py-1.5 pr-2 text-right align-top tabular-nums">{item.discount ? formatMoney(item.discount) : "—"}</td>
              <td className="py-1.5 text-right align-top tabular-nums">{formatMoney(item.lineTotal)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="mt-4 flex justify-end">
        <table className="w-64 text-sm">
          <tbody>
            <tr><td className="py-1 text-black/70">Subtotal</td><td className="py-1 text-right tabular-nums">{formatMoney(invoice.subtotal)}</td></tr>
            <tr><td className="py-1 text-black/70">Discount</td><td className="py-1 text-right tabular-nums">-{formatMoney(invoice.discount)}</td></tr>
            <tr><td className="py-1 text-black/70">Taxable amount</td><td className="py-1 text-right tabular-nums">{formatMoney(taxableAmount)}</td></tr>
            <tr><td className="py-1 text-black/70">VAT (13%)</td><td className="py-1 text-right tabular-nums">{formatMoney(invoice.taxAmount)}</td></tr>
            <tr className="border-t-2 border-black/80 font-semibold"><td className="py-1.5">Total</td><td className="py-1.5 text-right tabular-nums">{formatMoney(invoice.total)}</td></tr>
          </tbody>
        </table>
      </div>

      <p className="mt-4 text-sm italic">{amountInWords(invoice.total)}</p>
      <p className="mt-1 text-sm">Payment method: {PAYMENT_METHOD_LABEL[invoice.paymentMethod] ?? invoice.paymentMethod}</p>

      <footer className="mt-12 flex items-end justify-between border-t border-black/20 pt-4 text-sm">
        <div>
          <p className="font-semibold">{businessExtra.invoiceFooterNote || "Thank you for your business!"}</p>
          <p className="text-xs text-black/60">Printed by {invoice.createdBy} on {new Date().toLocaleString("en-US")}</p>
        </div>
        <div className="text-center">
          <div className="h-10 w-40 border-b border-black/40" />
          <p className="mt-1 text-xs text-black/60">Authorized signature</p>
        </div>
      </footer>
    </main>
  );
}
