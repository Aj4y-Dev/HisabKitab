"use client";

import { AlertTriangle } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

interface ConfirmDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title?: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: "danger" | "warning";
}

/**
 * Shared confirmation dialog used for delete/destructive actions.
 * Built on Radix Dialog (via components/ui/dialog), so focus trap,
 * Escape-to-close, and aria-modal/role="dialog" are handled automatically.
 */
export default function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title = "Are you sure?",
  message,
  confirmLabel = "Delete",
  cancelLabel = "Cancel",
  variant = "danger",
}: ConfirmDialogProps) {
  const iconWrapClasses =
    variant === "danger" ? "bg-destructive/10" : "bg-warning/10";
  const iconClasses = variant === "danger" ? "text-destructive" : "text-warning";

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent
        showCloseButton={false}
        className="w-full max-w-sm gap-0 rounded-xl border border-border bg-card p-6 text-center ring-0 shadow-xl"
      >
        <div className="flex justify-center mb-3">
          <div
            className={`flex items-center justify-center w-12 h-12 rounded-full ${iconWrapClasses}`}
          >
            <AlertTriangle size={24} className={iconClasses} strokeWidth={2} />
          </div>
        </div>
        <DialogTitle className="text-base font-semibold text-card-foreground">
          {title}
        </DialogTitle>
        <p className="mt-1.5 text-sm text-muted-foreground">{message}</p>
        <div className="mt-5 flex gap-3">
          <Button variant="outline" className="flex-1" onClick={onClose}>
            {cancelLabel}
          </Button>
          <Button
            variant={variant === "danger" ? "destructive" : "default"}
            className={
              variant === "danger"
                ? "flex-1 bg-destructive text-destructive-foreground hover:bg-destructive/90"
                : "flex-1"
            }
            onClick={() => {
              onConfirm();
              onClose();
            }}
          >
            {confirmLabel}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
