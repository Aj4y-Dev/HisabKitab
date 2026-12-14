"use client";

import { useState } from "react";
import Link from "next/link";
import { Printer, Receipt, RotateCw } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import StatusBadge from "@/components/ui/status-badge";
import EmptyState from "@/components/ui/empty-state";
import { useToast } from "@/components/ui/toast";
import { usePaymentHistory, useCheckPaymentStatus, useInvalidateBilling } from "@/features/billing/hooks";
import { getErrorMessage } from "@/api/errors";
import { formatMoney } from "@/utils/format";
import type { PaymentStatus } from "@/api/manual-types";

const GATEWAY_LABEL: Record<string, string> = { ESEWA: "eSewa", KHALTI: "Khalti" };
const STATUS_BADGE: Record<PaymentStatus, { label: string; className: string }> = {
  completed: { label: "Completed", className: "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400" },
  pending: { label: "Pending", className: "bg-marigold-light text-marigold-dark dark:bg-marigold/15 dark:text-marigold" },
  failed: { label: "Failed", className: "bg-red-50 text-red-600 dark:bg-red-500/15 dark:text-red-400" },
  expired: { label: "Expired", className: "bg-muted text-muted-foreground" },
  refunded: { label: "Refunded", className: "bg-pale-blue-grey text-steel-blue dark:bg-dark-surface-2 dark:text-sky-accent" },
};

const PAGE_SIZE = 8;

export default function PaymentHistory() {
  const [page, setPage] = useState(1);
  const { toast } = useToast();
  const { data, isLoading } = usePaymentHistory(page, PAGE_SIZE);
  const checkStatus = useCheckPaymentStatus();
  const invalidate = useInvalidateBilling();

  const payments = data?.data ?? [];
  const total = data?.meta.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  async function handleCheckStatus(id: string) {
    try {
      const result = await checkStatus.mutateAsync(id);
      invalidate();
      toast({
        title: result.status === "completed" ? "Payment confirmed" : result.status === "failed" ? "Payment failed" : "Still pending",
        description: result.status === "pending" ? "The gateway hasn't confirmed this payment yet." : undefined,
        variant: result.status === "completed" ? "success" : result.status === "failed" ? "error" : "info",
      });
    } catch (err) {
      toast({ title: "Couldn't check payment status", description: getErrorMessage(err, ""), variant: "error" });
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Payment history</CardTitle>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="flex flex-col gap-2">
            {[1, 2, 3].map((i) => <div key={i} className="h-12 animate-pulse rounded-lg bg-muted" />)}
          </div>
        ) : payments.length === 0 ? (
          <EmptyState icon={Receipt} title="No payments yet" description="Your payment history will appear here once you upgrade." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground dark:border-dark-border">
                  <th className="py-2 pr-3">Date</th>
                  <th className="py-2 pr-3">Plan</th>
                  <th className="py-2 pr-3">Cycle</th>
                  <th className="py-2 pr-3">Gateway</th>
                  <th className="py-2 pr-3 text-right">Amount</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 pr-3">Order ID</th>
                  <th className="py-2"></th>
                </tr>
              </thead>
              <tbody>
                {payments.map((p) => (
                  <tr key={p.id} className="border-b border-border last:border-0 dark:border-dark-border">
                    <td className="py-2.5 pr-3 whitespace-nowrap">{new Date(p.createdAt).toLocaleDateString("en-US", { day: "numeric", month: "short", year: "numeric" })}</td>
                    <td className="py-2.5 pr-3">{p.planName}</td>
                    <td className="py-2.5 pr-3 capitalize">{p.billingCycle}</td>
                    <td className="py-2.5 pr-3">{GATEWAY_LABEL[p.gateway] ?? p.gateway}</td>
                    <td className="py-2.5 pr-3 text-right tabular-nums">{formatMoney(p.amount)}</td>
                    <td className="py-2.5 pr-3">
                      <StatusBadge label={STATUS_BADGE[p.status].label} className={STATUS_BADGE[p.status].className} />
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-xs text-muted-foreground">{p.orderId}</td>
                    <td className="py-2.5 text-right">
                      <div className="flex items-center justify-end gap-1">
                        {p.status === "pending" && (
                          <Button
                            variant="outline"
                            size="sm"
                            loading={checkStatus.isPending}
                            onClick={() => handleCheckStatus(p.id)}
                          >
                            <RotateCw size={13} />
                            Check status
                          </Button>
                        )}
                        {p.status === "completed" && (
                          <Button variant="ghost" size="icon-sm" asChild aria-label={`View receipt for ${p.orderId}`}>
                            <Link href={`/print/receipts/${p.id}`} target="_blank">
                              <Printer size={14} />
                            </Link>
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {totalPages > 1 && (
          <div className="mt-4 flex items-center justify-between text-sm">
            <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
              Previous
            </Button>
            <span className="text-muted-foreground">Page {page} of {totalPages}</span>
            <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
              Next
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
