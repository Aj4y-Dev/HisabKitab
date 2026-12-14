"use client";

/** Page pattern: status poller — starts in an indeterminate "checking" state and resolves to one of two terminal views (success / still-pending-after-30s) as the same background poll keeps running, same shape as a long-running export or report job would use. */
import { Suspense, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { CheckCircle2, Clock, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useCheckPaymentStatus, useInvalidateBilling } from "@/features/billing/hooks";
import type { CheckStatusResponse } from "@/api/manual-types";

const POLL_INTERVAL_MS = 2500;
const GIVE_UP_AFTER_MS = 30_000;

function SuccessContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const paymentId = searchParams.get("paymentId") ?? "";
  const checkStatus = useCheckPaymentStatus();
  const invalidate = useInvalidateBilling();

  const [result, setResult] = useState<CheckStatusResponse | null>(null);
  const [timedOut, setTimedOut] = useState(false);
  const startedAtRef = useRef(new Date().getTime());

  useEffect(() => {
    if (!paymentId) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;

    async function poll() {
      try {
        const response = await checkStatus.mutateAsync(paymentId);
        if (cancelled) return;
        if (response.status === "completed" || response.status === "failed") {
          setResult(response);
          invalidate();
          if (response.status === "failed") {
            router.replace(`/billing/failed?paymentId=${encodeURIComponent(paymentId)}`);
          }
          return;
        }
        if (Date.now() - startedAtRef.current >= GIVE_UP_AFTER_MS) {
          setTimedOut(true);
          return;
        }
        timer = setTimeout(poll, POLL_INTERVAL_MS);
      } catch {
        if (!cancelled) timer = setTimeout(poll, POLL_INTERVAL_MS);
      }
    }
    void poll();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paymentId]);

  function checkAgain() {
    setTimedOut(false);
    startedAtRef.current = Date.now();
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-pale-blue-grey px-6 dark:bg-dark-bg">
      <Card className="w-full max-w-md">
        <CardContent className="flex flex-col items-center gap-4 py-8 text-center">
          {result?.status === "completed" ? (
            <>
              <div className="flex h-14 w-14 items-center justify-center rounded-full bg-emerald-50 dark:bg-emerald-500/15">
                <CheckCircle2 size={28} className="text-emerald-500" />
              </div>
              <div>
                <h1 className="text-lg font-semibold text-charcoal dark:text-dark-text">Payment successful</h1>
                <p className="mt-1 text-sm text-muted-foreground">
                  You&apos;re now on the {result.plan?.name ?? "new"} plan.
                </p>
              </div>
              <Button asChild className="mt-2 w-full">
                <Link href="/dashboard">Go to dashboard</Link>
              </Button>
            </>
          ) : timedOut ? (
            <>
              <div className="flex h-14 w-14 items-center justify-center rounded-full bg-marigold-light dark:bg-marigold/15">
                <Clock size={28} className="text-marigold-dark dark:text-marigold" />
              </div>
              <div>
                <h1 className="text-lg font-semibold text-charcoal dark:text-dark-text">Still confirming your payment</h1>
                <p className="mt-1 text-sm text-muted-foreground">
                  We&apos;ll update your plan as soon as the payment is confirmed. This can take a few minutes.
                </p>
              </div>
              <Button variant="outline" className="mt-2 w-full" onClick={checkAgain}>
                Check again
              </Button>
              <Button variant="ghost" asChild className="w-full">
                <Link href="/dashboard/settings/billing">Back to billing</Link>
              </Button>
            </>
          ) : (
            <>
              <Loader2 size={32} className="animate-spin text-steel-blue dark:text-sky-accent" />
              <div>
                <h1 className="text-lg font-semibold text-charcoal dark:text-dark-text">Confirming your payment…</h1>
                <p className="mt-1 text-sm text-muted-foreground">This usually only takes a few seconds.</p>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export default function BillingSuccessPage() {
  return (
    <Suspense fallback={null}>
      <SuccessContent />
    </Suspense>
  );
}
