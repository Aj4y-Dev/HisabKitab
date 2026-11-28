import type { ReactNode } from "react";

interface SettingsSectionProps {
  title: string;
  description?: string;
  children: ReactNode;
  /** Red-bordered variant for danger zones. */
  danger?: boolean;
  /** Optional content rendered at the top-right of the section header. */
  action?: ReactNode;
}

/**
 * A flat, scannable settings section: heading + short description, then a
 * bordered container. Rows inside should use SettingsRow for the divided
 * label/control pattern.
 */
export default function SettingsSection({
  title,
  description,
  children,
  danger = false,
  action,
}: SettingsSectionProps) {
  return (
    <section>
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2
            className={`text-sm font-semibold ${danger ? "text-destructive" : "text-foreground"}`}
          >
            {title}
          </h2>
          {description && (
            <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>
          )}
        </div>
        {action}
      </div>
      <div
        className={`mt-3 rounded-lg border ${
          danger ? "border-destructive/30" : "border-border"
        } bg-card`}
      >
        {children}
      </div>
    </section>
  );
}
