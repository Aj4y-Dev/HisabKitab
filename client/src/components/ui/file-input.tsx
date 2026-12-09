"use client";

import { Upload } from "lucide-react";
import { cn } from "cn";

export interface FileInputProps {
  accept?: string;
  multiple?: boolean;
  onFilesSelected?: (files: FileList) => void;
  disabled?: boolean;
  className?: string;
}

/**
 * Placeholder drop zone — no upload endpoint exists yet
 * (docs/backend-gaps.md). Swap for a real upload once one ships.
 */
export default function FileInput({
  accept,
  multiple,
  onFilesSelected,
  disabled,
  className,
}: FileInputProps) {
  return (
    <label
      className={cn(
        "flex cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border bg-muted/30 px-4 py-8 text-center transition-colors hover:border-ring hover:bg-muted/50",
        disabled && "pointer-events-none opacity-50",
        className,
      )}
    >
      <Upload size={20} className="text-muted-foreground" />
      <span className="text-sm font-medium text-foreground">
        Click to upload or drag and drop
      </span>
      <span className="text-xs text-muted-foreground">
        Not wired up yet — this is a placeholder.
      </span>
      <input
        type="file"
        accept={accept}
        multiple={multiple}
        disabled={disabled}
        className="sr-only"
        onChange={(e) => e.target.files && onFilesSelected?.(e.target.files)}
      />
    </label>
  );
}
