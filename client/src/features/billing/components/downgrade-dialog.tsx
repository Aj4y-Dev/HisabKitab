"use client";

import { AlertTriangle } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { useScheduleDowngrade, useInvalidateBilling, buildDowngradePreview } from "@/features/billing/hooks";
import { getErrorMessage } from "@/api/errors";
import type { Plan, SubscriptionMe } from "@/api/manual-types";
import type { BillingCycle } from "./plan-comparison";

export default function DowngradeDialog({
  plan,
  cycle,
  subscription,
  onClose,
}: {
  plan: Plan;
  cycle: BillingCycle;
  subscription: SubscriptionMe;
  onClose: () => void;
}) {
  const { toast } = useToast();
  const scheduleDowngrade = useScheduleDowngrade();
  const invalidate = useInvalidateBilling();

  const preview = buildDowngradePreview(subscription.usage, plan, subscription.expiresAt);
  const effectiveLabel = new Date(preview.effectiveAt).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });

  async function handleConfirm() {
    try {
      await scheduleDowngrade.mutateAsync({ planId: plan.id, billingCycle: cycle });
      invalidate();
      toast({ title: `Downgrade scheduled`, description: `You'll move to ${plan.name} on ${effectiveLabel}.`, variant: "success" });
      onClose();
    } catch (err) {
      toast({ title: "Couldn't schedule downgrade", description: getErrorMessage(err, ""), variant: "error" });
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Downgrade to {plan.name}</DialogTitle>
        </DialogHeader>

        <div className="flex flex-col gap-4">
          <p className="text-sm text-charcoal dark:text-dark-text">
            This takes effect at the end of your current billing period, on <strong>{effectiveLabel}</strong>. You&apos;ll keep your
            current plan&apos;s limits until then.
          </p>

          {preview.overLimitItems.length > 0 && (
            <div className="flex flex-col gap-2 rounded-lg border border-marigold/40 bg-marigold-light/40 px-3.5 py-3 text-sm text-warning dark:border-marigold/30 dark:bg-marigold/10 dark:text-marigold">
              {preview.overLimitItems.map((item) => (
                <div key={item.resource} className="flex items-start gap-2">
                  <AlertTriangle size={15} className="mt-0.5 shrink-0" />
                  <span>
                    You have {item.current} {item.label}, {plan.name} allows {item.newLimit}. Existing data stays, you won&apos;t be
                    able to add more once this takes effect.
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={scheduleDowngrade.isPending}>
            Cancel
          </Button>
          <Button variant="destructive" onClick={handleConfirm} loading={scheduleDowngrade.isPending}>
            Confirm downgrade
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
