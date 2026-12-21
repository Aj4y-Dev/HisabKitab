export type StatusBadgeVariant = "success" | "danger" | "warning" | "info" | "neutral" | "purple";

/**
 * Every pair below is verified at >=4.5:1 (WCAG AA, normal text) in BOTH
 * light and dark mode by scripts/check-status-badge-contrast.mjs, which
 * CI/local runs can re-run after any edit here. Unlike the Tailwind
 * palette shades these replaced (e.g. emerald-600 on emerald-50 measured
 * 3.58:1), these are opaque in both modes — no bg-X-500/NN alpha over a
 * surface color, so the ratio holds regardless of what the badge sits on.
 */
const VARIANT_CLASSES: Record<StatusBadgeVariant, string> = {
  success: "bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-400",
  danger: "bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-400",
  warning: "bg-marigold-light text-marigold-dark dark:bg-[#3a2607] dark:text-marigold",
  info: "bg-pale-blue-grey text-steel-blue dark:bg-dark-surface-2 dark:text-[#9cc1e8]",
  neutral: "bg-muted text-muted-foreground",
  purple: "bg-indigo-50 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300",
};

interface StatusBadgeProps {
  label: string;
  variant: StatusBadgeVariant;
  /** Extra, non-color classes only (e.g. layout). Color always comes from variant. */
  className?: string;
}

/**
 * Reusable status badge (colored pill) used across sales, purchases,
 * inventory, suppliers, expenses, customers, khata, barcodes, and the
 * admin panel. Color pairs live here, not at call sites, so a contrast
 * fix only has to happen once.
 */
export default function StatusBadge({ label, variant, className }: StatusBadgeProps) {
  return (
    <span
      className={`text-xs font-semibold px-2.5 py-1 rounded-full ${VARIANT_CLASSES[variant]}${className ? ` ${className}` : ""}`}
    >
      {label}
    </span>
  );
}
