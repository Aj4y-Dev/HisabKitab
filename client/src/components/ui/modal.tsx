"use client";

import type { ReactNode } from "react";
import { X } from "lucide-react";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogTitle,
} from "@/components/ui/dialog";

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  /** Max width class. Defaults to "sm:max-w-lg" */
  maxWidth?: string;
}

/**
 * Shared modal used across all dashboard features. Built on Radix Dialog
 * (via components/ui/dialog), so focus trap, Escape-to-close, and
 * aria-modal/role="dialog" are handled automatically.
 */
export default function Modal({
  open,
  onClose,
  title,
  children,
  maxWidth = "sm:max-w-lg",
}: ModalProps) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent
        showCloseButton={false}
        className={`${maxWidth} flex max-h-[90vh] w-full flex-col gap-0 overflow-hidden rounded-xl border border-border bg-card p-0 text-card-foreground ring-0 shadow-xl`}
      >
        <div className="flex shrink-0 items-center justify-between border-b border-border px-5 py-4">
          <DialogTitle className="text-base font-semibold text-card-foreground">
            {title}
          </DialogTitle>
          <DialogClose
            aria-label="Close"
            className="flex h-8 w-8 items-center justify-center rounded-lg transition-colors hover:bg-muted"
          >
            <X size={16} className="text-muted-foreground" strokeWidth={2.25} />
          </DialogClose>
        </div>
        <div className="overflow-y-auto p-5">{children}</div>
      </DialogContent>
    </Dialog>
  );
}
