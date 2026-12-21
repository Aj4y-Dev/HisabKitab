import type { ReactNode } from "react";

interface SettingsRowProps {
  label: string;
  helperText?: string;
  children: ReactNode;
  /** Render children stacked full-width (e.g. for a text input row) instead
   * of as a right-aligned control. */
  stacked?: boolean;
  /** id of the single form control `children` renders, so the label is programmatically associated with it (not just visually adjacent) in both the stacked and side-by-side layouts. */
  htmlFor?: string;
}

/**
 * The standard setting-row pattern: label + helper text on the left,
 * control on the right. Stacks vertically on mobile automatically.
 */
export default function SettingsRow({
  label,
  helperText,
  children,
  stacked = false,
  htmlFor,
}: SettingsRowProps) {
  if (stacked) {
    return (
      <div className="settings-row border-b border-border p-4 last:border-0">
        <label htmlFor={htmlFor} className="text-sm font-medium text-foreground">{label}</label>
        {helperText && (
          <p className="mt-0.5 text-sm text-muted-foreground">{helperText}</p>
        )}
        <div className="mt-2.5">{children}</div>
      </div>
    );
  }

  return (
    <div className="settings-row flex flex-col gap-3 border-b border-border p-4 last:border-0 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <label htmlFor={htmlFor} className="text-sm font-medium text-foreground">{label}</label>
        {helperText && (
          <p className="mt-0.5 text-sm text-muted-foreground">{helperText}</p>
        )}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}
