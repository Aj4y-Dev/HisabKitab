"use client";

import { useParams } from "next/navigation";
import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useBusinessControllerFindOne } from "@/api/generated/businesses/businesses";
import { useInvoice } from "@/features/invoices/hooks";
import { formatMoney } from "@/utils/format";

const PAYMENT_METHOD_LABEL: Record<string, string> = {
  CASH: "Cash",
  CREDIT: "Credit (Khata)",
  BANK_TRANSFER: "Bank Transfer",
  CARD: "Card",
  ESEWA: "eSewa",
  KHALTI: "Khalti",
};

function Row({ left, right, bold }: { left: string; right: string; bold?: boolean }) {
  return (
    <div className={`flex justify-between gap-2 ${bold ? "font-bold" : ""}`}>
      <span className="truncate">{left}</span>
      <span className="shrink-0 tabular-nums">{right}</span>
    </div>
  );
}

export default function InvoiceReceiptPrintPage() {
  const { businessId, id } = useParams<{ businessId: string; id: string }>();
  const { data: business } = useBusinessControllerFindOne(businessId);
  const { data: invoice } = useInvoice(businessId, id);

  if (!business || !invoice) {
    return <div className="p-10 text-center text-sm text-muted-foreground">Loading receipt…</div>;
  }

  return (
    <main className="mx-auto w-[80mm] bg-white p-3 font-mono text-[11px] leading-snug text-black print:p-0">
      <style>{"@page { size: 80mm auto; margin: 2mm; }"}</style>

      <div className="mb-3 flex justify-center print:hidden">
        <Button size="sm" onClick={() => window.print()}>
          <Printer size={14} />
          Print receipt
        </Button>
      </div>

      <div className="text-center">
        <p className="text-sm font-bold">{business.name}</p>
        <p>{business.address}</p>
        <p>{business.contactNumber}</p>
        {business.panNumber && <p>PAN: {business.panNumber}</p>}
      </div>

      <div className="my-2 border-t border-dashed border-black" />

      <Row left={invoice.invoiceNumber} right={new Date(invoice.createdAt).toLocaleDateString("en-GB")} />
      <Row left={new Date(invoice.createdAt).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })} right={invoice.customer?.name ?? "Walk-in"} />

      <div className="my-2 border-t border-dashed border-black" />

      {invoice.items.map((item) => (
        <div key={item.id} className="mb-1">
          <p className="truncate">{item.product?.name ?? "Product"}</p>
          <Row left={`  ${item.quantity} x ${formatMoney(item.unitPrice)}`} right={formatMoney(item.lineTotal)} />
        </div>
      ))}

      <div className="my-2 border-t border-dashed border-black" />

      <Row left="Subtotal" right={formatMoney(invoice.subtotal)} />
      <Row left="Discount" right={`-${formatMoney(invoice.discount)}`} />
      <Row left="VAT (13%)" right={formatMoney(invoice.taxAmount)} />
      <Row left="TOTAL" right={formatMoney(invoice.total)} bold />

      <div className="my-2 border-t border-dashed border-black" />

      <Row left="Paid via" right={PAYMENT_METHOD_LABEL[invoice.paymentMethod] ?? invoice.paymentMethod} />
      {invoice.paymentMethod === "CREDIT" && <Row left="Amount paid" right={formatMoney(invoice.amountPaid)} />}

      <div className="my-2 border-t border-dashed border-black" />

      <p className="text-center">Thank you! Visit again.</p>
      <p className="mt-1 text-center text-[9px] text-black/60">{new Date().toLocaleString("en-US")}</p>
    </main>
  );
}
