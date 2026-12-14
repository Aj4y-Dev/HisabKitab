"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Loader2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { useCheckout } from "@/features/billing/hooks";
import { getErrorMessage } from "@/api/errors";
import { formatMoney } from "@/utils/format";
import { CreateCheckoutDtoGateway } from "@/api/generated/models/createCheckoutDtoGateway";
import type { CheckoutResponse, Plan } from "@/api/manual-types";
import type { BillingCycle } from "./plan-comparison";

const GATEWAYS: { value: CreateCheckoutDtoGateway; label: string }[] = [
  { value: CreateCheckoutDtoGateway.ESEWA, label: "eSewa" },
  { value: CreateCheckoutDtoGateway.KHALTI, label: "Khalti" },
];

export default function CheckoutDialog({
  plan,
  cycle,
  onClose,
}: {
  plan: Plan;
  cycle: BillingCycle;
  onClose: () => void;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const checkout = useCheckout();
  const [gateway, setGateway] = useState<CreateCheckoutDtoGateway>(CreateCheckoutDtoGateway.ESEWA);
  // The checkout call itself creates the pending payment row — it must
  // only ever fire once per dialog. Its result (including any
  // upgradeWarning) is cached here; a warning just gates the SAME
  // already-issued redirectUrl behind one extra explicit confirm.
  const [result, setResult] = useState<CheckoutResponse | null>(null);

  const price = cycle === "yearly" ? plan.priceYearly : plan.priceMonthly;

  async function handleConfirm() {
    if (result) {
      router.push(result.redirectUrl);
      return;
    }
    try {
      const response = await checkout.mutateAsync({ planId: plan.id, billingCycle: cycle, gateway });
      if (response.upgradeWarning) {
        setResult(response);
      } else {
        router.push(response.redirectUrl);
      }
    } catch (err) {
      toast({
        title: "Couldn't start checkout",
        description: getErrorMessage(err, "The payment gateway may be unavailable. Try again shortly."),
        variant: "error",
      });
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{result ? "One thing before you continue" : `Upgrade to ${plan.name}`}</DialogTitle>
        </DialogHeader>

        {result ? (
          <div className="flex flex-col gap-4">
            <div className="flex items-start gap-2.5 rounded-lg border border-marigold/40 bg-marigold-light/40 px-3.5 py-3 text-sm text-warning dark:border-marigold/30 dark:bg-marigold/10 dark:text-marigold">
              <AlertTriangle size={16} className="mt-0.5 shrink-0" />
              <span>{result.upgradeWarning}</span>
            </div>
            <p className="text-sm text-muted-foreground">
              You&apos;ll be charged {formatMoney(price)} for {plan.name}, billed {cycle}, via {GATEWAYS.find((g) => g.value === gateway)?.label}.
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            <div className="flex items-center justify-between rounded-lg border border-border bg-card px-4 py-3 dark:border-dark-border">
              <div>
                <p className="font-medium text-charcoal dark:text-dark-text">{plan.name}</p>
                <p className="text-xs capitalize text-muted-foreground">{cycle} billing</p>
              </div>
              <p className="text-lg font-semibold tabular-nums text-charcoal dark:text-dark-text">{formatMoney(price)}</p>
            </div>

            <div>
              <p className="mb-2 text-sm font-medium text-charcoal dark:text-dark-text">Pay with</p>
              <div className="flex gap-2" role="radiogroup" aria-label="Payment gateway">
                {GATEWAYS.map((g) => (
                  <Button
                    key={g.value}
                    type="button"
                    role="radio"
                    aria-checked={gateway === g.value}
                    variant={gateway === g.value ? "default" : "outline"}
                    onClick={() => setGateway(g.value)}
                    className="flex-1"
                  >
                    {g.label}
                  </Button>
                ))}
              </div>
            </div>
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={checkout.isPending}>
            Cancel
          </Button>
          <Button onClick={handleConfirm} disabled={checkout.isPending}>
            {checkout.isPending ? <Loader2 size={16} className="animate-spin" /> : null}
            {result ? "Continue to payment" : "Confirm"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
