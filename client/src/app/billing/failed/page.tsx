"use client";

/** Page pattern: terminal error state — a single-card "what happened, now what" screen, same shape as /account-suspended but for a recoverable (not account-wide) failure. */
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { Mail, Phone, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { usePaymentDetail } from "@/features/billing/hooks";

const SUPPORT_EMAIL = "support@hisabkitab.app";
const SUPPORT_PHONE = "+977-1-4123456";

const FRIENDLY_REASON: Record<string, string> = {
  insufficient_balance: "There wasn't enough balance in your wallet to complete this payment.",
  declined: "Your bank or gateway declined this payment.",
  timeout: "The payment timed out before it could be confirmed.",
  cancelled: "The payment was cancelled before it completed.",
};

function FailedContent() {
  const searchParams = useSearchParams();
  const paymentId = searchParams.get("paymentId");
  const { data: payment } = usePaymentDetail(paymentId);

  const reason = payment?.failureReason ?? FRIENDLY_REASON[searchParams.get("reason") ?? ""] ?? "The payment gateway couldn't confirm this payment.";

  return (
    <div className="flex min-h-screen items-center justify-center bg-pale-blue-grey px-6 dark:bg-dark-bg">
      <Card className="w-full max-w-md">
        <CardContent className="flex flex-col items-center gap-4 py-8 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-red-50 dark:bg-red-500/15">
            <XCircle size={28} className="text-red-500 dark:text-red-400" />
          </div>
          <div>
            <h1 className="text-lg font-semibold text-charcoal dark:text-dark-text">Payment didn&apos;t go through</h1>
            <p className="mt-1 text-sm text-muted-foreground">{reason}</p>
            {payment?.orderId && <p className="mt-2 text-xs text-muted-foreground">Order {payment.orderId}</p>}
          </div>

          <Button asChild className="mt-2 w-full">
            <Link href="/dashboard/settings/billing/change-plan">Try again</Link>
          </Button>

          <div className="mt-2 w-full space-y-2 rounded-lg border border-border bg-pale-blue-grey px-4 py-3 text-left dark:border-dark-border dark:bg-dark-surface-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Still stuck?</p>
            <a href={`mailto:${SUPPORT_EMAIL}`} className="flex items-center gap-2 text-sm font-medium text-charcoal hover:text-steel-blue dark:text-dark-text dark:hover:text-sky-accent">
              <Mail size={14} className="text-steel-blue dark:text-sky-accent" />
              {SUPPORT_EMAIL}
            </a>
            <a href={`tel:${SUPPORT_PHONE}`} className="flex items-center gap-2 text-sm font-medium text-charcoal hover:text-steel-blue dark:text-dark-text dark:hover:text-sky-accent">
              <Phone size={14} className="text-steel-blue dark:text-sky-accent" />
              {SUPPORT_PHONE}
            </a>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

export default function BillingFailedPage() {
  return (
    <Suspense fallback={null}>
      <FailedContent />
    </Suspense>
  );
}
