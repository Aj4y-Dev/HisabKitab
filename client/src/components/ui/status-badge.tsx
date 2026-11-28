interface StatusBadgeProps {
  label: string;
  /** Tailwind class string for bg + text color. */
  className: string;
}

/**
 * Reusable status badge (colored pill) used across sales, purchases,
 * inventory, suppliers, expenses, customers, khata, and barcodes.
 */
export default function StatusBadge({ label, className }: StatusBadgeProps) {
  return (
    <span
      className={`text-xs font-semibold px-2.5 py-1 rounded-full ${className}`}
    >
      {label}
    </span>
  );
}
