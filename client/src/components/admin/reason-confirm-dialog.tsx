"use client";

import { useState } from "react";
import { AlertTriangle } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";

const MIN_REASON_LENGTH = 10;

interface ReasonConfirmDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: (reason: string) => void;
  title: string;
  message: string;
  confirmLabel?: string;
  variant?: "danger" | "warning";
  loading?: boolean;
}

/**
 * Shared confirm dialog for every sensitive admin action (suspend,
 * reactivate, force-logout, soft-delete, restore, override, extend-trial,
 * cancel, mark-refunded, deactivate-admin, run-job) — a typed reason of
 * at least 10 characters is required before the confirm button enables,
 * matching the real backend's own validation (handlers-admin-*.ts mirror
 * this same minimum).
 */
export default function ReasonConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  message,
  confirmLabel = "Confirm",
  variant = "danger",
  loading = false,
}: ReasonConfirmDialogProps) {
  const [reason, setReason] = useState("");
  const valid = reason.trim().length >= MIN_REASON_LENGTH;

  function handleClose() {
    setReason("");
    onClose();
  }

  const iconWrapClasses = variant === "danger" ? "bg-destructive/10" : "bg-warning/10";
  const iconClasses = variant === "danger" ? "text-destructive" : "text-warning";

  return (
    <Dialog open={open} onOpenChange={(next) => !next && handleClose()}>
      <DialogContent showCloseButton={false} className="w-full max-w-sm gap-0 rounded-xl border border-border bg-card p-6 text-center ring-0 shadow-xl">
        <div className="mb-3 flex justify-center">
          <div className={`flex h-12 w-12 items-center justify-center rounded-full ${iconWrapClasses}`}>
            <AlertTriangle size={24} className={iconClasses} strokeWidth={2} />
          </div>
        </div>
        <DialogTitle className="text-base font-semibold text-card-foreground">{title}</DialogTitle>
        <p className="mt-1.5 text-sm text-muted-foreground">{message}</p>

        <div className="mt-4 text-left">
          <label htmlFor="reason-confirm-textarea" className="mb-1.5 block text-xs font-medium text-muted-foreground">
            Reason (required, min {MIN_REASON_LENGTH} characters)
          </label>
          <Textarea
            id="reason-confirm-textarea"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            rows={3}
            placeholder="Explain why you're taking this action — this is recorded in the audit log."
            disabled={loading}
            autoFocus
          />
        </div>

        <div className="mt-5 flex gap-3">
          <Button variant="outline" className="flex-1" onClick={handleClose} disabled={loading}>
            Cancel
          </Button>
          <Button
            variant={variant === "danger" ? "destructive" : "default"}
            className={variant === "danger" ? "flex-1 bg-destructive text-destructive-foreground hover:bg-destructive/90" : "flex-1"}
            disabled={!valid}
            loading={loading}
            onClick={() => onConfirm(reason.trim())}
          >
            {confirmLabel}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
