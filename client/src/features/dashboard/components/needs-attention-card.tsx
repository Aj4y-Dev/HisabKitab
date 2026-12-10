"use client";

import Link from "next/link";
import { CheckCircle2, ChevronRight, FileWarning, PackageX, TriangleAlert, Wallet, Banknote } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { DashboardSummary } from "@/features/dashboard/hooks";

export default function NeedsAttentionCard({
  summary,
  businessId,
}: {
  summary: DashboardSummary;
  businessId: string;
}) {
  const { needsAttention } = summary;
  const items = [
    {
      key: "lowStock",
      count: needsAttention.lowStockCount,
      label: "Low stock items",
      icon: TriangleAlert,
      tone: "text-marigold-dark dark:text-marigold",
      href: `/dashboard/b/${businessId}/stock/low-stock`,
    },
    {
      key: "outOfStock",
      count: needsAttention.outOfStockCount,
      label: "Out of stock items",
      icon: PackageX,
      tone: "text-red-500 dark:text-red-400",
      href: `/dashboard/b/${businessId}/stock/low-stock?tab=out`,
    },
    {
      key: "overdueCredit",
      count: needsAttention.overdueCustomerCreditCount,
      label: "Customers with overdue credit",
      icon: Wallet,
      tone: "text-steel-blue dark:text-sky-accent",
      href: `/dashboard/b/${businessId}/customers`,
    },
    {
      key: "unpaidPurchases",
      count: needsAttention.unpaidSupplierPurchasesCount,
      label: "Unpaid supplier purchases",
      icon: Banknote,
      tone: "text-steel-blue dark:text-sky-accent",
      href: `/dashboard/b/${businessId}/purchases`,
    },
    {
      key: "draftInvoices",
      count: needsAttention.draftInvoicesCount,
      label: "Draft invoices not issued",
      icon: FileWarning,
      tone: "text-muted-text dark:text-dark-muted",
      href: `/dashboard/b/${businessId}/invoices`,
    },
  ].filter((item) => item.count > 0);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Needs attention</CardTitle>
      </CardHeader>
      <CardContent>
        {items.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-8 text-center">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-emerald-50 dark:bg-emerald-500/15">
              <CheckCircle2 size={20} className="text-emerald-600 dark:text-emerald-400" />
            </div>
            <p className="text-sm font-medium text-charcoal dark:text-dark-text">All caught up</p>
          </div>
        ) : (
          <div className="flex flex-col gap-1">
            {items.map((item) => (
              <Link
                key={item.key}
                href={item.href}
                className="-mx-2 flex items-center justify-between gap-2 rounded-lg px-2 py-2 hover:bg-pale-blue-grey dark:hover:bg-dark-surface-2"
              >
                <div className="flex items-center gap-2.5">
                  <item.icon size={16} className={item.tone} />
                  <span className="text-sm text-charcoal dark:text-dark-text">{item.label}</span>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <span className="text-sm font-semibold text-charcoal dark:text-dark-text">{item.count}</span>
                  <ChevronRight size={14} className="text-muted-text dark:text-dark-muted" />
                </div>
              </Link>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
