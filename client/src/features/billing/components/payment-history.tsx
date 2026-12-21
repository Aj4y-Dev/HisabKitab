"use client";

import { useState } from "react";
import Link from "next/link";
import { Printer, Receipt, RotateCw } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import StatusBadge from "@/components/ui/status-badge";
import type { StatusBadgeVariant } from "@/components/ui/status-badge";
import EmptyState from "@/components/ui/empty-state";
import { useToast } from "@/components/ui/toast";
import { usePaymentHistory, useCheckPaymentStatus, useInvalidateBilling } from "@/features/billing/hooks";
import { getErrorMessage } from "@/api/errors";
import { formatMoney } from "@/utils/format";
import type { PaymentStatus } from "@/api/manual-types";

const GATEWAY_LABEL: Record<string, string> = { ESEWA: "eSewa", KHALTI: "Khalti" };
const STATUS_BADGE: Record<PaymentStatus, { label: string; variant: StatusBadgeVariant }> = {
  completed: { label: "Completed", variant: "success" },
  pending: { label: "Pending", variant: "warning" },
  failed: { label: "Failed", variant: "danger" },
  expired: { label: "Expired", variant: "neutral" },
  refunded: { label: "Refunded", variant: "info" },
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
          <>
            {/* Card layout — below sm, matching DataTable's responsive pattern
                so a dense multi-column table doesn't get squeezed on mobile. */}
            <div className="flex flex-col gap-2.5 sm:hidden">
              {payments.map((p) => (
                <div key={p.id} className="rounded-xl border border-border bg-card p-3.5 dark:border-dark-border">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-medium">{p.planName} · <span className="capitalize text-muted-foreground">{p.billingCycle}</span></p>
                      <p className="text-xs text-muted-foreground">
                        {new Date(p.createdAt).toLocaleDateString("en-US", { day: "numeric", month: "short", year: "numeric" })}
                      </p>
                    </div>
                    <p className="shrink-0 text-right text-sm font-semibold tabular-nums">{formatMoney(p.amount)}</p>
                  </div>
                  <div className="mt-2.5 flex items-center justify-between gap-2">
                    <StatusBadge label={STATUS_BADGE[p.status].label} variant={STATUS_BADGE[p.status].variant} />
                    <p className="min-w-0 truncate text-xs text-muted-foreground">
                      {GATEWAY_LABEL[p.gateway] ?? p.gateway} · <span className="font-mono">{p.orderId}</span>
                    </p>
                  </div>
                  {(p.status === "pending" || p.status === "completed") && (
                    <div className="mt-2.5 flex justify-end">
                      {p.status === "pending" ? (
                        <Button
                          variant="outline"
                          size="sm"
                          loading={checkStatus.isPending}
                          onClick={() => handleCheckStatus(p.id)}
                        >
                          <RotateCw size={13} />
                          Check status
                        </Button>
                      ) : (
                        <Button variant="outline" size="sm" asChild>
                          <Link href={`/print/receipts/${p.id}`} target="_blank">
                            <Printer size={13} />
                            View receipt
                          </Link>
                        </Button>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>

            {/* Table layout — sm and up */}
            <div className="hidden overflow-x-auto sm:block">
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
                      <StatusBadge label={STATUS_BADGE[p.status].label} variant={STATUS_BADGE[p.status].variant} />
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
          </>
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
