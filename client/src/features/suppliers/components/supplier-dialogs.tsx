"use client";

import { useState } from "react";
import { ArrowRight } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import MoneyInput from "@/components/ui/money-input";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select";
import { useToast } from "@/components/ui/toast";
import { getErrorMessage } from "@/api/errors";
import { formatMoney } from "@/utils/format";
import { usePurchasesList, useRecordPurchasePayment } from "@/features/purchases/hooks";
import { useRecordSupplierAdjustment, useInvalidateSupplierLedger } from "@/features/suppliers/hooks";

function BalancePreview({ from, to }: { from: number; to: number }) {
  return (
    <div className="flex items-center justify-center gap-3 rounded-lg border border-border bg-pale-blue-grey/50 py-3 text-sm dark:border-dark-border dark:bg-dark-surface-2">
      <span className="text-muted-foreground">Payable before</span>
      <span className="font-semibold tabular-nums">{formatMoney(from)}</span>
      <ArrowRight size={14} className="text-muted-foreground" />
      <span className="text-muted-foreground">After</span>
      <span className="font-semibold tabular-nums text-steel-blue dark:text-sky-accent">{formatMoney(Math.max(0, to))}</span>
    </div>
  );
}

interface DialogProps {
  businessId: string;
  supplierId: string;
  supplierName: string;
  outstanding: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess?: () => void;
}

export function SupplierPaymentDialog({ businessId, supplierId, supplierName, outstanding, open, onOpenChange, onSuccess }: DialogProps) {
  const { data: purchases } = usePurchasesList(businessId, {
    page: 1,
    limit: 100,
    supplierId,
    status: "RECEIVED",
  });
  const unpaid = (purchases?.data ?? []).filter((p) => p.paymentStatus !== "PAID");

  const [purchaseId, setPurchaseId] = useState<string>("");
  const [amount, setAmount] = useState<number | null>(null);
  const recordPayment = useRecordPurchasePayment(businessId);
  const invalidate = useInvalidateSupplierLedger(businessId, supplierId);
  const { toast } = useToast();

  const selectedPurchase = unpaid.find((p) => p.id === purchaseId);
  const due = selectedPurchase ? selectedPurchase.total - selectedPurchase.amountPaid : 0;
  const amountValue = amount ?? 0;

  async function handleSubmit() {
    if (!selectedPurchase) {
      toast({ title: "Pick which purchase this payment is for", variant: "error" });
      return;
    }
    if (!amountValue || amountValue <= 0) {
      toast({ title: "Enter an amount greater than 0", variant: "error" });
      return;
    }
    try {
      await recordPayment.mutateAsync({ id: selectedPurchase.id, amount: amountValue });
      invalidate();
      toast({ title: "Payment recorded", variant: "success" });
      onOpenChange(false);
      setAmount(null);
      setPurchaseId("");
      onSuccess?.();
    } catch (err) {
      toast({ title: getErrorMessage(err, "Couldn't record payment"), variant: "error" });
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Record payment — {supplierName}</DialogTitle>
        </DialogHeader>
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="payment-purchase">Purchase</Label>
            <Select value={purchaseId} onValueChange={setPurchaseId}>
              <SelectTrigger id="payment-purchase" className="w-full"><SelectValue placeholder="Pick an unpaid purchase" /></SelectTrigger>
              <SelectContent>
                {unpaid.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.purchaseNumber} — due {formatMoney(p.total - p.amountPaid)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="payment-amount">Amount</Label>
            <div className="flex gap-2">
              <MoneyInput id="payment-amount" value={amount} onChange={setAmount} className="flex-1" disabled={!selectedPurchase} />
              <Button type="button" variant="outline" disabled={!selectedPurchase} onClick={() => setAmount(due)}>
                Pay in full
              </Button>
            </div>
          </div>
          <BalancePreview from={outstanding} to={outstanding - amountValue} />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={handleSubmit} disabled={!selectedPurchase || !amountValue || amountValue > due} loading={recordPayment.isPending}>
            Record payment
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function SupplierAdjustmentDialog({ businessId, supplierId, supplierName, outstanding, open, onOpenChange, onSuccess }: DialogProps) {
  const [direction, setDirection] = useState<"increase" | "decrease">("increase");
  const [amount, setAmount] = useState<number | null>(null);
  const [reason, setReason] = useState("");
  const recordAdjustment = useRecordSupplierAdjustment(businessId);
  const invalidate = useInvalidateSupplierLedger(businessId, supplierId);
  const { toast } = useToast();
  const amountValue = amount ?? 0;
  const signedAmount = direction === "increase" ? amountValue : -amountValue;

  async function handleSubmit() {
    if (!amountValue || amountValue <= 0) {
      toast({ title: "Enter a non-zero amount", variant: "error" });
      return;
    }
    if (!reason.trim()) {
      toast({ title: "A reason is required", variant: "error" });
      return;
    }
    try {
      await recordAdjustment.mutateAsync({ id: supplierId, data: { amount: signedAmount, reason } });
      invalidate();
      toast({ title: "Adjustment recorded", variant: "success" });
      onOpenChange(false);
      setAmount(null);
      setReason("");
      onSuccess?.();
    } catch (err) {
      toast({ title: getErrorMessage(err, "Couldn't record adjustment"), variant: "error" });
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Manual adjustment — {supplierName}</DialogTitle>
        </DialogHeader>
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="sup-adjustment-direction">Direction</Label>
              <Select value={direction} onValueChange={(v) => setDirection(v as typeof direction)}>
                <SelectTrigger id="sup-adjustment-direction" className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="increase">Increase owed</SelectItem>
                  <SelectItem value="decrease">Decrease owed</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="sup-adjustment-amount">Amount</Label>
              <MoneyInput id="sup-adjustment-amount" value={amount} onChange={setAmount} />
            </div>
          </div>
          <BalancePreview from={outstanding} to={outstanding + signedAmount} />
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="sup-adjustment-reason">Reason</Label>
            <Input id="sup-adjustment-reason" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Why this adjustment is needed" />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={handleSubmit} disabled={!amountValue || !reason.trim()} loading={recordAdjustment.isPending}>
            Save adjustment
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
