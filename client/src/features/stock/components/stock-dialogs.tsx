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
import QuantityInput from "@/components/ui/quantity-input";
import { useToast } from "@/components/ui/toast";
import { getErrorMessage } from "@/api/errors";
import { useStockIn, useStockOut, useStockAdjustment, useInvalidateStock } from "@/features/stock/hooks";

interface StockDialogProps {
  businessId: string;
  product: { id: string; name: string; currentStock: number };
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess?: () => void;
}

function StockPreview({ from, to }: { from: number; to: number }) {
  return (
    <div className="flex items-center justify-center gap-3 rounded-lg border border-border bg-pale-blue-grey/50 py-3 text-sm dark:border-dark-border dark:bg-dark-surface-2">
      <span className="text-muted-foreground dark:text-dark-muted">Current</span>
      <span className="font-semibold tabular-nums">{from}</span>
      <ArrowRight size={14} className="text-muted-foreground dark:text-dark-muted" />
      <span className="text-muted-foreground dark:text-dark-muted">New</span>
      <span className="font-semibold tabular-nums text-steel-blue dark:text-sky-accent">{to}</span>
    </div>
  );
}

export function StockInDialog({ businessId, product, open, onOpenChange, onSuccess }: StockDialogProps) {
  const [quantity, setQuantity] = useState(1);
  const [reason, setReason] = useState("");
  const stockIn = useStockIn();
  const invalidate = useInvalidateStock(businessId);
  const { toast } = useToast();

  async function handleSubmit() {
    try {
      await stockIn.mutateAsync({ businessId, productId: product.id, data: { quantity, reason: reason || undefined } });
      invalidate();
      toast({ title: `Stocked in ${quantity} units`, variant: "success" });
      onOpenChange(false);
      setQuantity(1);
      setReason("");
      onSuccess?.();
    } catch (err) {
      toast({ title: getErrorMessage(err, "Couldn't record stock-in"), variant: "error" });
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Stock in — {product.name}</DialogTitle>
        </DialogHeader>
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="stock-in-quantity">Quantity received</Label>
            <QuantityInput id="stock-in-quantity" value={quantity} onChange={setQuantity} min={1} />
          </div>
          <StockPreview from={product.currentStock} to={product.currentStock + quantity} />
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="stock-in-reason">Reason (optional)</Label>
            <Input id="stock-in-reason" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Restock from supplier" />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={handleSubmit} disabled={quantity <= 0} loading={stockIn.isPending}>
            Stock in
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function StockOutDialog({ businessId, product, open, onOpenChange, onSuccess }: StockDialogProps) {
  const [quantity, setQuantity] = useState(1);
  const [reason, setReason] = useState("");
  const stockOut = useStockOut();
  const invalidate = useInvalidateStock(businessId);
  const { toast } = useToast();
  const newStock = Math.max(0, product.currentStock - quantity);
  const exceeds = quantity > product.currentStock;

  async function handleSubmit() {
    try {
      await stockOut.mutateAsync({ businessId, productId: product.id, data: { quantity, reason: reason || undefined } });
      invalidate();
      toast({ title: `Stocked out ${quantity} units`, variant: "success" });
      onOpenChange(false);
      setQuantity(1);
      setReason("");
      onSuccess?.();
    } catch (err) {
      toast({ title: getErrorMessage(err, "Couldn't record stock-out"), variant: "error" });
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Stock out — {product.name}</DialogTitle>
        </DialogHeader>
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="stock-out-quantity">Quantity removed</Label>
            <QuantityInput id="stock-out-quantity" value={quantity} onChange={setQuantity} min={1} max={product.currentStock} />
          </div>
          <StockPreview from={product.currentStock} to={newStock} />
          {exceeds && (
            <p className="text-xs font-medium text-red-500 dark:text-red-400">
              Only {product.currentStock} in stock — can&apos;t remove more than that.
            </p>
          )}
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="stock-out-reason">Reason</Label>
            <Input id="stock-out-reason" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Damaged, expired, etc." />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            variant="destructive"
            onClick={handleSubmit}
            disabled={quantity <= 0 || exceeds}
            loading={stockOut.isPending}
          >
            Stock out
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function AdjustmentDialog({ businessId, product, open, onOpenChange, onSuccess }: StockDialogProps) {
  const [counted, setCounted] = useState(product.currentStock);
  const [reason, setReason] = useState("");
  const adjustment = useStockAdjustment();
  const invalidate = useInvalidateStock(businessId);
  const { toast } = useToast();

  async function handleSubmit() {
    if (!reason.trim()) {
      toast({ title: "A reason is required for adjustments", variant: "error" });
      return;
    }
    try {
      await adjustment.mutateAsync({ businessId, productId: product.id, data: { quantity: counted, reason } });
      invalidate();
      toast({ title: "Stock adjusted", variant: "success" });
      onOpenChange(false);
      setReason("");
      onSuccess?.();
    } catch (err) {
      toast({ title: getErrorMessage(err, "Couldn't adjust stock"), variant: "error" });
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Adjust stock — {product.name}</DialogTitle>
        </DialogHeader>
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="stock-adjust-quantity">Counted quantity</Label>
            <QuantityInput id="stock-adjust-quantity" value={counted} onChange={setCounted} min={0} />
          </div>
          <StockPreview from={product.currentStock} to={counted} />
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="stock-adjust-reason">Reason</Label>
            <Input id="stock-adjust-reason" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Physical stock count, shrinkage, etc." />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={handleSubmit} disabled={!reason.trim()} loading={adjustment.isPending}>
            Save adjustment
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
