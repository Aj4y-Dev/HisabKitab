"use client";

/** Page pattern: transient bridge screen — mock-mode stand-in for the real gateway's own hosted payment page, auto-advancing after a short simulated delay. */
import { Suspense, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";

const GATEWAY_LABEL: Record<string, string> = { ESEWA: "eSewa", KHALTI: "Khalti" };

function CheckoutRedirectContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const orderId = searchParams.get("orderId") ?? "";
  const paymentId = searchParams.get("paymentId") ?? "";
  const gateway = searchParams.get("gateway") ?? "";

  useEffect(() => {
    const timer = setTimeout(() => {
      router.replace(`/billing/success?orderId=${encodeURIComponent(orderId)}&paymentId=${encodeURIComponent(paymentId)}`);
    }, 1800);
    return () => clearTimeout(timer);
  }, [router, orderId, paymentId]);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-white px-6 text-center dark:bg-dark-bg">
      <Loader2 size={32} className="animate-spin text-steel-blue dark:text-sky-accent" />
      <div>
        <p className="text-lg font-semibold text-charcoal dark:text-dark-text">
          Redirecting to {GATEWAY_LABEL[gateway] ?? "your payment gateway"}…
        </p>
        <p className="mt-1 text-sm text-muted-foreground">Order {orderId}</p>
      </div>
      <p className="max-w-sm text-xs text-muted-foreground">
        In production this would hand off to {GATEWAY_LABEL[gateway] ?? "the gateway"}&apos;s own hosted payment page. In mock mode, it
        just simulates the wait.
      </p>
    </div>
  );
}

export default function CheckoutRedirectPage() {
  return (
    <Suspense fallback={null}>
      <CheckoutRedirectContent />
    </Suspense>
  );
}
