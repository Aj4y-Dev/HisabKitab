"use client";

import { AnimatePresence, motion } from "motion/react";
import { Button } from "@/components/ui/button";

interface UnsavedChangesBarProps {
  visible: boolean;
  saving: boolean;
  onCancel: () => void;
  onSave: () => void;
}

/**
 * Sticky bottom bar shown while a settings form has unsaved edits.
 * Positioned within the settings content column, not the full viewport.
 */
export default function UnsavedChangesBar({
  visible,
  saving,
  onCancel,
  onSave,
}: UnsavedChangesBarProps) {
  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 12 }}
          transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
          className="sticky bottom-4 z-10 mt-6 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-card p-3.5 shadow-lg"
        >
          <p className="text-sm font-medium text-foreground">
            You have unsaved changes
          </p>
          <div className="flex gap-2">
            <Button variant="outline" onClick={onCancel} disabled={saving}>
              Cancel
            </Button>
            <Button onClick={onSave} loading={saving}>
              {saving ? "Saving" : "Save"}
            </Button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
