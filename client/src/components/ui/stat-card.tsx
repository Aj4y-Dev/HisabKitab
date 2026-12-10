import type { IconComponent, Tone, TrendDirection } from "@/types/common";
import { ArrowUpRight, ArrowDownRight } from "lucide-react";

interface StatCardProps {
  label: string;
  value: string;
  icon: IconComponent;
  /** Optional trend change text e.g. "+12.5%" */
  change?: string;
  /** Direction of the trend arrow */
  trend?: TrendDirection;
  /** Whether this card should have an alert accent (left border) */
  alert?: boolean;
  /** Color tone for the icon background */
  tone?: Tone;
}

/**
 * Reusable stat card used across dashboard, reports, today-summary,
 * inventory, sales, and most other feature pages.
 */
export default function StatCard({
  label,
  value,
  icon: Icon,
  change,
  trend,
  alert = false,
  tone = "blue",
}: StatCardProps) {
  const iconBgClasses =
    alert || tone === "marigold"
      ? "bg-marigold-light dark:bg-marigold/20"
      : tone === "green"
        ? "bg-emerald-50 dark:bg-emerald-500/15"
        : tone === "red"
          ? "bg-red-50 dark:bg-red-500/15"
          : "bg-pale-blue-grey dark:bg-dark-surface-2";

  const iconColorClasses =
    alert || tone === "marigold"
      ? "text-marigold-dark dark:text-marigold"
      : tone === "green"
        ? "text-emerald-600 dark:text-emerald-400"
        : tone === "red"
          ? "text-red-500 dark:text-red-400"
          : "text-steel-blue dark:text-sky-accent";

  return (
    <div
      className={
        alert
          ? "bg-white dark:bg-dark-surface border border-border dark:border-dark-border border-l-4 border-l-marigold rounded-xl p-4"
          : "bg-white dark:bg-dark-surface border border-border dark:border-dark-border rounded-xl p-4"
      }
    >
      <div className="flex items-center justify-between mb-3">
        <div
          className={`w-9 h-9 rounded-lg flex items-center justify-center ${iconBgClasses}`}
        >
          <Icon size={18} className={iconColorClasses} />
        </div>
        {change && (
          <span
            className={
              trend === "up"
                ? "flex items-center gap-0.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400"
                : "flex items-center gap-0.5 text-xs font-semibold text-marigold-dark dark:text-marigold"
            }
          >
            {trend === "up" ? (
              <ArrowUpRight size={14} />
            ) : trend === "down" ? (
              <ArrowDownRight size={14} />
            ) : null}
            {change}
          </span>
        )}
      </div>
      <p className="text-xl font-semibold text-charcoal dark:text-dark-text tracking-tight">
        {value}
      </p>
      <p className="text-xs font-medium text-muted-foreground dark:text-dark-muted mt-1">
        {label}
      </p>
    </div>
  );
}
