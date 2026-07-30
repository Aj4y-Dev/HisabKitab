"use client";

import { useMemo, useState, type ComponentType } from "react";
import { motion } from "motion/react";
import {
  BarChart3,
  ChevronDown,
  TrendingUp,
  TrendingDown,
  Wallet,
  PiggyBank,
  Package,
  Trophy,
  ArrowUpRight,
  ArrowDownRight,
} from "lucide-react";

type IconComponent = ComponentType<{
  className?: string;
  strokeWidth?: number;
}>;

type MonthlyFigure = {
  month: string; // short label e.g. "Feb"
  sales: number;
  purchases: number;
};

type TopItem = {
  name: string;
  unitsSold: number;
  revenue: number;
};

type Range = "3m" | "6m" | "12m";

const MONTHLY_DATA: MonthlyFigure[] = [
  { month: "Aug", sales: 182000, purchases: 121000 },
  { month: "Sep", sales: 165000, purchases: 138000 },
  { month: "Oct", sales: 198000, purchases: 129000 },
  { month: "Nov", sales: 210000, purchases: 145000 },
  { month: "Dec", sales: 241000, purchases: 156000 },
  { month: "Jan", sales: 176000, purchases: 118000 },
  { month: "Feb", sales: 189000, purchases: 132000 },
  { month: "Mar", sales: 224000, purchases: 149000 },
  { month: "Apr", sales: 233000, purchases: 160000 },
  { month: "May", sales: 205000, purchases: 137000 },
  { month: "Jun", sales: 248000, purchases: 163000 },
  { month: "Jul", sales: 267000, purchases: 171000 },
];

const TOP_ITEMS: TopItem[] = [
  { name: "Basmati Rice 25kg", unitsSold: 142, revenue: 454400 },
  { name: "Coca-Cola 250ml (crate)", unitsSold: 210, revenue: 367500 },
  { name: "Mustard Oil 5L", unitsSold: 96, revenue: 273600 },
  { name: "Surf Excel 1kg", unitsSold: 188, revenue: 169200 },
  { name: "Wai Wai Noodles (carton)", unitsSold: 74, revenue: 148000 },
];

const RANGE_MONTHS: Record<Range, number> = { "3m": 3, "6m": 6, "12m": 12 };

function formatNPR(amount: number) {
  return `Rs. ${amount.toLocaleString("en-IN")}`;
}

function formatCompactNPR(amount: number) {
  if (amount >= 100000) return `Rs. ${(amount / 100000).toFixed(1)}L`;
  if (amount >= 1000) return `Rs. ${(amount / 1000).toFixed(0)}K`;
  return `Rs. ${amount}`;
}

export default function ReportsPage() {
  const [range, setRange] = useState<Range>("6m");

  const data = useMemo(() => {
    const count = RANGE_MONTHS[range];
    return MONTHLY_DATA.slice(-count);
  }, [range]);

  const totals = useMemo(() => {
    const sales = data.reduce((sum, d) => sum + d.sales, 0);
    const purchases = data.reduce((sum, d) => sum + d.purchases, 0);
    const profit = sales - purchases;
    const margin = sales > 0 ? (profit / sales) * 100 : 0;

    const prevSales = data.length > 1 ? data[data.length - 2].sales : 0;
    const lastSales = data[data.length - 1]?.sales ?? 0;
    const salesChangePct =
      prevSales > 0 ? ((lastSales - prevSales) / prevSales) * 100 : 0;

    return { sales, purchases, profit, margin, salesChangePct };
  }, [data]);

  const maxValue = useMemo(() => {
    return Math.max(...data.map((d) => Math.max(d.sales, d.purchases)), 1);
  }, [data]);

  const topItemsMax = Math.max(...TOP_ITEMS.map((i) => i.revenue), 1);

  return (
    <div className="p-6 lg:p-8">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-charcoal dark:text-dark-text">
            Reports
          </h1>
          <p className="mt-1 text-sm text-muted dark:text-dark-muted">
            Profit, cash flow, and best-selling items at a glance.
          </p>
        </div>

        <div className="relative">
          <select
            value={range}
            onChange={(e) => setRange(e.target.value as Range)}
            className="appearance-none rounded-lg border border-border dark:border-dark-border bg-white dark:bg-dark-surface py-2.5 pl-3 pr-9 text-sm text-charcoal dark:text-dark-text outline-none transition-colors focus:border-steel-blue dark:focus:border-sky-accent cursor-pointer"
          >
            <option value="3m">Last 3 months</option>
            <option value="6m">Last 6 months</option>
            <option value="12m">Last 12 months</option>
          </select>
          <ChevronDown
            className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted dark:text-dark-muted"
            strokeWidth={2.25}
          />
        </div>
      </div>

      {/* Stats */}
      <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard
          icon={Wallet}
          label="Total sales"
          value={formatNPR(totals.sales)}
          trend={totals.salesChangePct}
        />
        <StatCard
          icon={Package}
          label="Total purchases"
          value={formatNPR(totals.purchases)}
        />
        <StatCard
          icon={PiggyBank}
          label="Net profit"
          value={formatNPR(totals.profit)}
          accent
        />
        <StatCard
          icon={BarChart3}
          label="Profit margin"
          value={`${totals.margin.toFixed(1)}%`}
        />
      </div>

      {/* Sales vs Purchases chart */}
      <div className="mt-8 rounded-xl border border-border dark:border-dark-border bg-white dark:bg-dark-surface p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-charcoal dark:text-dark-text">
            Sales vs Purchases
          </h2>
          <div className="flex items-center gap-4 text-xs text-muted dark:text-dark-muted">
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-steel-blue dark:bg-sky-accent" />
              Sales
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-marigold" />
              Purchases
            </span>
          </div>
        </div>

        <div className="mt-6 flex items-end gap-3 lg:gap-5">
          {data.map((d, i) => (
            <div
              key={d.month}
              className="flex flex-1 flex-col items-center gap-2"
            >
              <div className="flex h-48 w-full items-end justify-center gap-1">
                <motion.div
                  initial={{ height: 0 }}
                  animate={{ height: `${(d.sales / maxValue) * 100}%` }}
                  transition={{ duration: 0.4, delay: i * 0.03 }}
                  className="w-full max-w-[16px] rounded-t-sm bg-steel-blue dark:bg-sky-accent"
                  title={formatNPR(d.sales)}
                />
                <motion.div
                  initial={{ height: 0 }}
                  animate={{ height: `${(d.purchases / maxValue) * 100}%` }}
                  transition={{ duration: 0.4, delay: i * 0.03 + 0.05 }}
                  className="w-full max-w-[16px] rounded-t-sm bg-marigold"
                  title={formatNPR(d.purchases)}
                />
              </div>
              <span className="text-xs font-medium text-muted dark:text-dark-muted">
                {d.month}
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-5">
        {/* Best-selling items */}
        <div className="rounded-xl border border-border dark:border-dark-border bg-white dark:bg-dark-surface p-5 lg:col-span-3">
          <div className="flex items-center gap-2">
            <Trophy className="h-4 w-4 text-marigold" strokeWidth={2.25} />
            <h2 className="text-sm font-semibold text-charcoal dark:text-dark-text">
              Best-selling items
            </h2>
          </div>

          <div className="mt-5 space-y-4">
            {TOP_ITEMS.map((item, i) => (
              <div key={item.name}>
                <div className="flex items-center justify-between text-sm">
                  <span className="font-medium text-charcoal dark:text-dark-text">
                    {i + 1}. {item.name}
                  </span>
                  <span className="text-muted dark:text-dark-muted">
                    {item.unitsSold} units &middot;{" "}
                    <span className="font-medium text-charcoal dark:text-dark-text">
                      {formatNPR(item.revenue)}
                    </span>
                  </span>
                </div>
                <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-pale-blue-grey dark:bg-dark-surface-2">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{
                      width: `${(item.revenue / topItemsMax) * 100}%`,
                    }}
                    transition={{ duration: 0.4, delay: i * 0.05 }}
                    className="h-full rounded-full bg-steel-blue dark:bg-sky-accent"
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Cash flow summary */}
        <div className="rounded-xl border border-border dark:border-dark-border bg-white dark:bg-dark-surface p-5 lg:col-span-2">
          <h2 className="text-sm font-semibold text-charcoal dark:text-dark-text">
            Cash flow summary
          </h2>

          <div className="mt-5 space-y-4">
            <CashFlowRow
              icon={ArrowUpRight}
              label="Money in (sales)"
              value={formatNPR(totals.sales)}
              positive
            />
            <CashFlowRow
              icon={ArrowDownRight}
              label="Money out (purchases)"
              value={formatNPR(totals.purchases)}
            />
            <div className="h-px w-full bg-border dark:bg-dark-border" />
            <CashFlowRow
              icon={PiggyBank}
              label="Net cash flow"
              value={formatNPR(totals.profit)}
              positive={totals.profit >= 0}
              emphasis
            />
          </div>

          <p className="mt-5 text-xs leading-relaxed text-muted dark:text-dark-muted">
            Based on recorded sales and purchase entries for the selected
            period. Khata dues and supplier dues are not yet settled in cash and
            are excluded from this figure.
          </p>
        </div>
      </div>
    </div>
  );
}

function StatCard({
  icon: Icon,
  label,
  value,
  accent,
  trend,
}: {
  icon: IconComponent;
  label: string;
  value: string;
  accent?: boolean;
  trend?: number;
}) {
  return (
    <div className="rounded-xl border border-border dark:border-dark-border bg-white dark:bg-dark-surface p-4">
      <div className="flex items-center gap-2.5">
        <div
          className={`flex h-9 w-9 items-center justify-center rounded-lg ${
            accent
              ? "bg-marigold-light dark:bg-marigold/20"
              : "bg-pale-blue-grey dark:bg-dark-surface-2"
          }`}
        >
          <Icon
            className={`h-4.5 w-4.5 ${
              accent
                ? "text-marigold-dark dark:text-marigold"
                : "text-steel-blue dark:text-sky-accent"
            }`}
            strokeWidth={2}
          />
        </div>
        <span className="text-xs font-medium text-muted dark:text-dark-muted">
          {label}
        </span>
      </div>
      <div className="mt-3 flex items-center gap-2">
        <p className="text-xl font-semibold tracking-tight text-charcoal dark:text-dark-text">
          {value}
        </p>
        {typeof trend === "number" && trend !== 0 && (
          <span
            className={`flex items-center gap-0.5 text-xs font-semibold ${
              trend > 0
                ? "text-emerald-600 dark:text-emerald-400"
                : "text-red-500 dark:text-red-400"
            }`}
          >
            {trend > 0 ? (
              <TrendingUp className="h-3.5 w-3.5" strokeWidth={2.5} />
            ) : (
              <TrendingDown className="h-3.5 w-3.5" strokeWidth={2.5} />
            )}
            {Math.abs(trend).toFixed(1)}%
          </span>
        )}
      </div>
    </div>
  );
}

function CashFlowRow({
  icon: Icon,
  label,
  value,
  positive,
  emphasis,
}: {
  icon: IconComponent;
  label: string;
  value: string;
  positive?: boolean;
  emphasis?: boolean;
}) {
  return (
    <div className="flex items-center justify-between">
      <div className="flex items-center gap-2.5">
        <div
          className={`flex h-8 w-8 items-center justify-center rounded-lg ${
            positive
              ? "bg-emerald-50 dark:bg-emerald-500/15"
              : emphasis
                ? "bg-red-50 dark:bg-red-500/15"
                : "bg-pale-blue-grey dark:bg-dark-surface-2"
          }`}
        >
          <Icon
            className={`h-4 w-4 ${
              positive
                ? "text-emerald-600 dark:text-emerald-400"
                : emphasis
                  ? "text-red-500 dark:text-red-400"
                  : "text-steel-blue dark:text-sky-accent"
            }`}
            strokeWidth={2.25}
          />
        </div>
        <span
          className={`text-sm ${
            emphasis
              ? "font-semibold text-charcoal dark:text-dark-text"
              : "text-muted dark:text-dark-muted"
          }`}
        >
          {label}
        </span>
      </div>
      <span
        className={`text-sm font-semibold ${
          emphasis
            ? positive
              ? "text-emerald-600 dark:text-emerald-400"
              : "text-red-500 dark:text-red-400"
            : "text-charcoal dark:text-dark-text"
        }`}
      >
        {value}
      </span>
    </div>
  );
}
