import type { IconComponent } from "@/types/common";

interface EmptyStateProps {
  icon: IconComponent;
  title: string;
  description?: string;
}

/**
 * Shared empty state display used when tables/lists have no data.
 */
export default function EmptyState({
  icon: Icon,
  title,
  description,
}: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 py-16 text-center">
      <Icon
        className="h-8 w-8 text-muted-foreground dark:text-dark-muted"
        strokeWidth={1.75}
      />
      <p className="text-sm font-medium text-charcoal dark:text-dark-text">
        {title}
      </p>
      {description && (
        <p className="text-xs text-muted-foreground dark:text-dark-muted max-w-xs">
          {description}
        </p>
      )}
    </div>
  );
}
