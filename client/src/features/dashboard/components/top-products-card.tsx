"use client";

import Link from "next/link";
import { Package } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import EmptyState from "@/components/ui/empty-state";
import { formatMoney } from "@/utils/format";
import type { DashboardSummary } from "@/features/dashboard/hooks";

export default function TopProductsCard({
  summary,
  businessId,
}: {
  summary: DashboardSummary;
  businessId: string;
}) {
  const maxRevenue = Math.max(...summary.topProducts.map((p) => p.revenue), 1);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Top products this period</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {summary.topProducts.length === 0 ? (
          <EmptyState icon={Package} title="No sales yet" description="Your best sellers will show up here." />
        ) : (
          summary.topProducts.map((p) => (
            <Link
              key={p.productId}
              href={`/dashboard/b/${businessId}/products/${p.productId}`}
              className="-mx-2 flex flex-col gap-1 rounded-lg px-2 py-1.5 hover:bg-pale-blue-grey dark:hover:bg-dark-surface-2"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="truncate text-sm font-medium text-charcoal dark:text-dark-text">{p.name}</p>
                <span className="shrink-0 text-xs text-muted-foreground dark:text-dark-muted">
                  {p.unitsSold} sold
                </span>
              </div>
              <div className="flex items-center gap-2">
                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-pale-blue-grey dark:bg-dark-surface-2">
                  <div
                    className="h-full rounded-full bg-steel-blue dark:bg-sky-accent"
                    style={{ width: `${Math.round((p.revenue / maxRevenue) * 100)}%` }}
                  />
                </div>
                <span className="shrink-0 text-xs font-semibold text-charcoal dark:text-dark-text">
                  {formatMoney(p.revenue)}
                </span>
              </div>
            </Link>
          ))
        )}
      </CardContent>
    </Card>
  );
}
