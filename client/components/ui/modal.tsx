"use client";

import type { ReactNode } from "react";
import { motion, AnimatePresence } from "motion/react";
import { X } from "lucide-react";

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  /** Max width class. Defaults to "max-w-lg" */
  maxWidth?: string;
}

/**
 * Shared animated modal overlay used across all dashboard features.
 * Provides the consistent backdrop + slide-up animation + header with close button.
 */
export default function Modal({
  open,
  onClose,
  title,
  children,
  maxWidth = "max-w-lg",
}: ModalProps) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 24, scale: 0.97 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            className={`relative w-full ${maxWidth} rounded-xl border border-border dark:border-dark-border bg-white dark:bg-dark-surface shadow-xl max-h-[90vh] flex flex-col`}
          >
            {/* Header */}
            <div className="flex items-center justify-between px-5 py-4 border-b border-border dark:border-dark-border shrink-0">
              <h2 className="text-base font-semibold text-charcoal dark:text-dark-text">
                {title}
              </h2>
              <button
                type="button"
                onClick={onClose}
                className="flex items-center justify-center w-8 h-8 rounded-lg hover:bg-pale-blue-grey dark:hover:bg-dark-surface-2 transition-colors"
                aria-label="Close"
              >
                <X
                  size={16}
                  className="text-muted dark:text-dark-muted"
                  strokeWidth={2.25}
                />
              </button>
            </div>
            {/* Content */}
            <div className="overflow-y-auto p-5">{children}</div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
