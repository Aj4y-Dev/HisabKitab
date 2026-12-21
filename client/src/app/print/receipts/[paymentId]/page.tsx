"use client";

import { useParams } from "next/navigation";
import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { usePaymentDetail } from "@/features/billing/hooks";
import { formatMoney } from "@/utils/format";
import { adToBs } from "@/utils/nepali-date";

const GATEWAY_LABEL: Record<string, string> = { ESEWA: "eSewa", KHALTI: "Khalti" };
const STATUS_LABEL: Record<string, string> = {
  completed: "Paid",
  pending: "Pending",
  failed: "Failed",
  expired: "Expired",
  refunded: "Refunded",
};

export default function PaymentReceiptPrintPage() {
  const { paymentId } = useParams<{ paymentId: string }>();
  const { data: payment, isLoading } = usePaymentDetail(paymentId);

  if (isLoading || !payment) {
    return <div className="p-10 text-center text-sm text-muted-foreground">Loading receipt…</div>;
  }

  const date = new Date(payment.completedAt ?? payment.createdAt);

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
        <div>
          <h1 className="text-xl font-bold">HisabKitab</h1>
          <p className="text-sm">Payment Receipt</p>
        </div>
        <div className="text-right">
          <p className="text-sm font-medium">Order {payment.orderId}</p>
          <p className="text-sm">{date.toLocaleDateString("en-US", { day: "numeric", month: "short", year: "numeric" })}</p>
          <p className="text-xs text-black/60">{adToBs(date).format("YYYY MMMM D")} BS</p>
        </div>
      </header>

      <table className="mt-6 w-full border-collapse text-sm">
        <tbody>
          <tr className="border-b border-black/10"><td className="py-2 text-black/70">Plan</td><td className="py-2 text-right font-medium">{payment.planName}</td></tr>
          <tr className="border-b border-black/10"><td className="py-2 text-black/70">Billing cycle</td><td className="py-2 text-right capitalize">{payment.billingCycle}</td></tr>
          <tr className="border-b border-black/10"><td className="py-2 text-black/70">Payment method</td><td className="py-2 text-right">{GATEWAY_LABEL[payment.gateway] ?? payment.gateway}</td></tr>
          <tr className="border-b border-black/10"><td className="py-2 text-black/70">Status</td><td className="py-2 text-right">{STATUS_LABEL[payment.status] ?? payment.status}</td></tr>
          <tr className="border-b-2 border-black/80 font-semibold"><td className="py-2">Amount paid</td><td className="py-2 text-right tabular-nums">{formatMoney(payment.amount)}</td></tr>
        </tbody>
      </table>

      {payment.failureReason && <p className="mt-4 text-sm text-black/70">Note: {payment.failureReason}</p>}

      <footer className="mt-12 border-t border-black/20 pt-4 text-sm">
        <p className="font-semibold">Thank you for your business!</p>
        <p className="mt-1 text-xs text-black/60">This is a system-generated receipt and does not require a signature.</p>
      </footer>
    </main>
  );
}
