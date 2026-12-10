import type { ReactNode } from "react";

interface PageHeaderProps {
  title: string;
  description: string;
  /** Optional content rendered on the right side (buttons, badges, etc.) */
  children?: ReactNode;
}

/**
 * Consistent page header used across all dashboard pages.
 * Server-compatible — no client-side hooks.
 */
export default function PageHeader({
  title,
  description,
  children,
}: PageHeaderProps) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-charcoal dark:text-dark-text">
          {title}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground dark:text-dark-muted">
          {description}
        </p>
      </div>
      {children && <div className="flex items-center gap-3">{children}</div>}
    </div>
  );
}
