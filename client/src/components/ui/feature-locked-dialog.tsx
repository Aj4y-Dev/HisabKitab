"use client";

import { Dialog, DialogContent } from "@/components/ui/dialog";
import { FeatureLockedContent } from "@/components/ui/feature-locked";

export interface FeatureLockedDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  feature: string;
  planExpired: boolean;
}

/** Opened automatically by GlobalErrorEffects on a FEATURE_NOT_IN_PLAN error. */
export default function FeatureLockedDialog({
  open,
  onOpenChange,
  feature,
  planExpired,
}: FeatureLockedDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <FeatureLockedContent feature={feature} planExpired={planExpired} />
      </DialogContent>
    </Dialog>
  );
}
