"use client";

import Link from "next/link";
import { ArrowRight, ReceiptText } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import EmptyState from "@/components/ui/empty-state";
import { formatMoney } from "@/utils/format";
import type { DashboardSummary } from "@/features/dashboard/hooks";

const STATUS_VARIANT: Record<string, "default" | "secondary" | "success" | "warning" | "destructive"> = {
  DRAFT: "secondary",
  ISSUED: "default",
  PAID: "success",
  PARTIALLY_PAID: "warning",
  CANCELLED: "destructive",
};

const STATUS_LABEL: Record<string, string> = {
  DRAFT: "Draft",
  ISSUED: "Issued",
  PAID: "Paid",
  PARTIALLY_PAID: "Partially paid",
  CANCELLED: "Cancelled",
};

function timeAgo(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

export default function RecentInvoicesCard({
  summary,
  businessId,
}: {
  summary: DashboardSummary;
  businessId: string;
}) {
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle>Recent invoices</CardTitle>
        <Link
          href={`/dashboard/b/${businessId}/invoices`}
          className="flex items-center gap-1 text-xs font-medium text-steel-blue hover:text-sky-accent dark:text-sky-accent"
        >
          View all <ArrowRight size={12} />
        </Link>
      </CardHeader>
      <CardContent className="flex flex-col gap-1">
        {summary.recentInvoices.length === 0 ? (
          <EmptyState icon={ReceiptText} title="No invoices yet" />
        ) : (
          summary.recentInvoices.map((inv) => (
            <Link
              key={inv.id}
              href={`/dashboard/b/${businessId}/invoices/${inv.id}`}
              className="-mx-2 flex items-center justify-between gap-2 rounded-lg px-2 py-2 hover:bg-pale-blue-grey dark:hover:bg-dark-surface-2"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <p className="truncate text-sm font-medium text-charcoal dark:text-dark-text">
                    {inv.invoiceNumber}
                  </p>
                  <Badge variant={STATUS_VARIANT[inv.status] ?? "secondary"}>
                    {STATUS_LABEL[inv.status] ?? inv.status}
                  </Badge>
                </div>
                <p className="truncate text-xs text-muted-foreground dark:text-dark-muted">
                  {inv.customerName} · {timeAgo(inv.createdAt)}
                </p>
              </div>
              <span className="shrink-0 text-sm font-semibold text-charcoal dark:text-dark-text">
                {formatMoney(inv.total)}
              </span>
            </Link>
          ))
        )}
      </CardContent>
    </Card>
  );
}
