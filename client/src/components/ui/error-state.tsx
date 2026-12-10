"use client";

import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";

export interface ErrorStateProps {
  title?: string;
  description?: string;
  onRetry?: () => void;
}

/** Shown in place of a table/list/detail panel when its query failed. */
export default function ErrorState({
  title = "Something went wrong",
  description = "Couldn't load this. Try again.",
  onRetry,
}: ErrorStateProps) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 py-16 text-center">
      <AlertTriangle
        className="h-8 w-8 text-destructive"
        strokeWidth={1.75}
      />
      <p className="text-sm font-medium text-charcoal dark:text-dark-text">
        {title}
      </p>
      <p className="max-w-xs text-xs text-muted-foreground dark:text-dark-muted">
        {description}
      </p>
      {onRetry && (
        <Button size="sm" variant="outline" className="mt-2" onClick={onRetry}>
          Retry
        </Button>
      )}
    </div>
  );
}
