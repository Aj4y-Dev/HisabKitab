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
import { useRecordPayment, useRecordRefund, useRecordAdjustment, useInvalidateKhata } from "@/features/khata/hooks";

const PAYMENT_METHODS = ["Cash", "eSewa", "Khalti", "Bank transfer", "Cheque"] as const;

interface DialogProps {
  businessId: string;
  customerId: string;
  customerName: string;
  outstanding: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess?: () => void;
  /** Settling a specific invoice's balance, rather than the customer's running total. */
  invoiceId?: string;
}

function BalancePreview({ from, to }: { from: number; to: number }) {
  return (
    <div className="flex items-center justify-center gap-3 rounded-lg border border-border bg-pale-blue-grey/50 py-3 text-sm dark:border-dark-border dark:bg-dark-surface-2">
      <span className="text-muted-foreground dark:text-dark-muted">Outstanding before</span>
      <span className="font-semibold tabular-nums">{formatMoney(from)}</span>
      <ArrowRight size={14} className="text-muted-foreground dark:text-dark-muted" />
      <span className="text-muted-foreground dark:text-dark-muted">After</span>
      <span className="font-semibold tabular-nums text-steel-blue dark:text-sky-accent">{formatMoney(Math.max(0, to))}</span>
    </div>
  );
}

export function RecordPaymentDialog({ businessId, customerId, customerName, outstanding, open, onOpenChange, onSuccess, invoiceId }: DialogProps) {
  const [amount, setAmount] = useState<number | null>(null);
  const [method, setMethod] = useState<(typeof PAYMENT_METHODS)[number]>("Cash");
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [note, setNote] = useState("");
  const recordPayment = useRecordPayment();
  const invalidate = useInvalidateKhata(businessId, customerId);
  const { toast } = useToast();

  const amountValue = amount ?? 0;

  async function handleSubmit() {
    if (!amountValue || amountValue <= 0) {
      toast({ title: "Enter an amount greater than 0", variant: "error" });
      return;
    }
    try {
      await recordPayment.mutateAsync({
        businessId,
        customerId,
        data: { amount: amountValue, referenceId: invoiceId, notes: `${method} payment${note ? ` — ${note}` : ""} (${date})` },
      });
      invalidate();
      toast({ title: "Payment recorded", variant: "success" });
      onOpenChange(false);
      setAmount(null);
      setNote("");
      onSuccess?.();
    } catch (err) {
      toast({ title: getErrorMessage(err, "Couldn't record payment"), variant: "error" });
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Record payment — {customerName}</DialogTitle>
        </DialogHeader>
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="payment-amount">Amount</Label>
            <div className="flex gap-2">
              <MoneyInput id="payment-amount" value={amount} onChange={setAmount} className="flex-1" />
              <Button type="button" variant="outline" onClick={() => setAmount(outstanding)}>
                Settle full amount
              </Button>
            </div>
          </div>
          <BalancePreview from={outstanding} to={outstanding - amountValue} />
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="payment-method">Method</Label>
              <Select value={method} onValueChange={(v) => setMethod(v as typeof method)}>
                <SelectTrigger id="payment-method" className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {PAYMENT_METHODS.map((m) => (
                    <SelectItem key={m} value={m}>{m}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="payment-date">Date</Label>
              <Input id="payment-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="payment-note">Note (optional)</Label>
            <Input id="payment-note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Reference, receipt no., etc." />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={handleSubmit} disabled={!amountValue || amountValue > outstanding} loading={recordPayment.isPending}>
            Record payment
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function RefundDialog({ businessId, customerId, customerName, outstanding, open, onOpenChange, onSuccess }: DialogProps) {
  const [amount, setAmount] = useState<number | null>(null);
  const [reason, setReason] = useState("");
  const recordRefund = useRecordRefund();
  const invalidate = useInvalidateKhata(businessId, customerId);
  const { toast } = useToast();
  const amountValue = amount ?? 0;

  async function handleSubmit() {
    if (!amountValue || amountValue <= 0) {
      toast({ title: "Enter an amount greater than 0", variant: "error" });
      return;
    }
    if (!reason.trim()) {
      toast({ title: "A reason is required", variant: "error" });
      return;
    }
    try {
      await recordRefund.mutateAsync({ businessId, customerId, data: { amount: amountValue, notes: reason } });
      invalidate();
      toast({ title: "Refund recorded", variant: "success" });
      onOpenChange(false);
      setAmount(null);
      setReason("");
      onSuccess?.();
    } catch (err) {
      toast({ title: getErrorMessage(err, "Couldn't record refund"), variant: "error" });
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Refund — {customerName}</DialogTitle>
        </DialogHeader>
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="refund-amount">Amount</Label>
            <MoneyInput id="refund-amount" value={amount} onChange={setAmount} />
          </div>
          <BalancePreview from={outstanding} to={outstanding - amountValue} />
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="refund-reason">Reason</Label>
            <Input id="refund-reason" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Why this refund is being given" />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button variant="destructive" onClick={handleSubmit} disabled={!amountValue || !reason.trim()} loading={recordRefund.isPending}>
            Record refund
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function AdjustmentDialog({ businessId, customerId, customerName, outstanding, open, onOpenChange, onSuccess }: DialogProps) {
  const [direction, setDirection] = useState<"increase" | "decrease">("increase");
  const [amount, setAmount] = useState<number | null>(null);
  const [reason, setReason] = useState("");
  const recordAdjustment = useRecordAdjustment();
  const invalidate = useInvalidateKhata(businessId, customerId);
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
      await recordAdjustment.mutateAsync({ businessId, customerId, data: { amount: signedAmount, notes: reason } });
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
          <DialogTitle>Manual adjustment — {customerName}</DialogTitle>
        </DialogHeader>
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="adjustment-direction">Direction</Label>
              <Select value={direction} onValueChange={(v) => setDirection(v as typeof direction)}>
                <SelectTrigger id="adjustment-direction" className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="increase">Increase owed</SelectItem>
                  <SelectItem value="decrease">Decrease owed</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="adjustment-amount">Amount</Label>
              <MoneyInput id="adjustment-amount" value={amount} onChange={setAmount} />
            </div>
          </div>
          <BalancePreview from={outstanding} to={outstanding + signedAmount} />
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="adjustment-reason">Reason</Label>
            <Input id="adjustment-reason" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Why this adjustment is needed" />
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
