"use client";

import Link from "next/link";
import { ArrowDownRight, ArrowUpRight, Banknote, HandCoins, TrendingUp, Wallet } from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { Skeleton } from "@/components/ui/skeleton";
import { formatCompactNPR, formatMoney } from "@/utils/format";
import type { DashboardSummary } from "@/features/dashboard/hooks";

function KpiCard({
  label,
  value,
  icon: Icon,
  tone,
  change,
  href,
}: {
  label: string;
  value: number;
  icon: typeof TrendingUp;
  tone: "blue" | "green" | "marigold" | "red";
  change?: { percent: number } | null;
  href?: string;
}) {
  const toneClasses: Record<string, string> = {
    blue: "bg-pale-blue-grey text-steel-blue dark:bg-dark-surface-2 dark:text-sky-accent",
    green: "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400",
    marigold: "bg-marigold-light/40 text-marigold-dark dark:bg-marigold/20 dark:text-marigold",
    red: "bg-red-50 text-red-500 dark:bg-red-500/15 dark:text-red-400",
  };

  const content = (
    <div className="rounded-xl border border-border bg-white p-4 transition-colors dark:border-dark-border dark:bg-dark-surface">
      <div className="flex items-center justify-between">
        <div className={`flex h-9 w-9 items-center justify-center rounded-lg ${toneClasses[tone]}`}>
          <Icon size={18} />
        </div>
        {change && (
          <span
            className={`flex items-center gap-0.5 text-xs font-semibold ${
              change.percent >= 0
                ? "text-emerald-600 dark:text-emerald-400"
                : "text-red-500 dark:text-red-400"
            }`}
          >
            {change.percent >= 0 ? <ArrowUpRight size={13} /> : <ArrowDownRight size={13} />}
            {Math.abs(change.percent)}%
          </span>
        )}
      </div>
      <Tooltip>
        <TooltipTrigger asChild>
          <p className="mt-3 text-xl font-semibold tracking-tight text-charcoal dark:text-dark-text">
            {formatCompactNPR(value)}
          </p>
        </TooltipTrigger>
        <TooltipContent>{formatMoney(value)}</TooltipContent>
      </Tooltip>
      <p className="mt-1 text-xs font-medium text-muted-foreground dark:text-dark-muted">{label}</p>
    </div>
  );

  if (href) {
    return (
      <Link href={href} className="block hover:-translate-y-0.5 transition-transform">
        {content}
      </Link>
    );
  }
  return content;
}

function CashCreditCard({ cash, credit }: { cash: number; credit: number }) {
  const total = cash + credit;
  const cashPct = total > 0 ? Math.round((cash / total) * 100) : 0;

  return (
    <div className="rounded-xl border border-border bg-white p-4 dark:border-dark-border dark:bg-dark-surface">
      <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400">
        <Banknote size={18} />
      </div>
      <div className="mt-3 flex items-end justify-between gap-2">
        <Tooltip>
          <TooltipTrigger asChild>
            <p className="text-lg font-semibold tracking-tight text-charcoal dark:text-dark-text">
              {formatCompactNPR(cash)}
            </p>
          </TooltipTrigger>
          <TooltipContent>Cash: {formatMoney(cash)}</TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger asChild>
            <p className="text-sm font-medium text-marigold-dark dark:text-marigold">
              {formatCompactNPR(credit)}
            </p>
          </TooltipTrigger>
          <TooltipContent>Credit: {formatMoney(credit)}</TooltipContent>
        </Tooltip>
      </div>
      <div className="mt-2 flex h-1.5 overflow-hidden rounded-full bg-marigold-light/50 dark:bg-marigold/20">
        <div className="bg-emerald-500 dark:bg-emerald-400" style={{ width: `${cashPct}%` }} />
      </div>
      <p className="mt-1.5 text-xs font-medium text-muted-foreground dark:text-dark-muted">
        Cash received vs credit given
      </p>
    </div>
  );
}

export function KpiRowSkeleton() {
  return (
    <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
      {Array.from({ length: 4 }).map((_, i) => (
        <Skeleton key={i} className="h-[108px] rounded-xl" />
      ))}
    </div>
  );
}

export default function KpiRow({
  summary,
  businessId,
  canViewReports,
}: {
  summary: DashboardSummary;
  businessId: string;
  canViewReports: boolean;
}) {
  return (
    <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
      {canViewReports ? (
        <KpiCard
          label="Sales"
          value={summary.sales.total}
          icon={TrendingUp}
          tone="blue"
          change={{ percent: summary.sales.changePercent }}
        />
      ) : (
        <KpiCard label="My sales" value={summary.sales.total} icon={TrendingUp} tone="blue" />
      )}
      <CashCreditCard cash={summary.cashVsCredit.cash} credit={summary.cashVsCredit.credit} />
      <KpiCard
        label="Receivables outstanding"
        value={summary.receivables.total}
        icon={Wallet}
        tone="marigold"
        href={`/dashboard/b/${businessId}/customers`}
      />
      <KpiCard
        label="Payables outstanding"
        value={summary.payables.total}
        icon={HandCoins}
        tone="red"
        href={`/dashboard/b/${businessId}/suppliers`}
      />
    </div>
  );
}
