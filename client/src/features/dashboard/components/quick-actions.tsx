"use client";

import { useState } from "react";
import Link from "next/link";
import {
  PackagePlus,
  PlusCircle,
  Receipt,
  ShoppingCart,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import Combobox, { type ComboboxOption } from "@/components/ui/combobox";
import QuantityInput from "@/components/ui/quantity-input";
import { Input } from "@/components/ui/input";
import { useStockIn, useInvalidateStock } from "@/features/stock/hooks";
import { useToast } from "@/components/ui/toast";
import { customInstance } from "@/api/axios-instance";
import type { Product } from "@/api/generated/models/product";
import type { PagedResponse } from "@/features/products/hooks";

interface QuickAction {
  key: string;
  label: string;
  icon: LucideIcon;
  shortcut: string;
  href?: string;
}

function QuickStockInDialog({
  businessId,
  open,
  onOpenChange,
}: {
  businessId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [product, setProduct] = useState<ComboboxOption | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [reason, setReason] = useState("");
  const stockIn = useStockIn();
  const invalidate = useInvalidateStock(businessId);
  const { toast } = useToast();

  async function loadProducts(search: string): Promise<ComboboxOption[]> {
    const res = await customInstance<PagedResponse<Product>>({
      url: `/businesses/${businessId}/products`,
      method: "GET",
      params: { search, limit: 10 },
    });
    return res.data.map((p) => ({ value: p.id, label: `${p.name} (${p.sku})` }));
  }

  async function handleSubmit() {
    if (!product) return;
    try {
      await stockIn.mutateAsync({
        businessId,
        productId: product.value,
        data: { quantity, reason: reason || undefined },
      });
      invalidate();
      toast({ title: `Stocked in ${quantity} units`, variant: "success" });
      onOpenChange(false);
      setProduct(null);
      setQuantity(1);
      setReason("");
    } catch {
      toast({ title: "Couldn't record stock-in", variant: "error" });
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Stock in</DialogTitle>
        </DialogHeader>
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="quick-stock-in-product">Product</Label>
            <Combobox id="quick-stock-in-product" value={product} onChange={setProduct} loadOptions={loadProducts} placeholder="Search products…" />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="quick-stock-in-quantity">Quantity</Label>
            <QuantityInput id="quick-stock-in-quantity" value={quantity} onChange={setQuantity} min={1} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="quick-stock-in-reason">Reason (optional)</Label>
            <Input id="quick-stock-in-reason" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Restock from supplier" />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={handleSubmit} disabled={!product || stockIn.isPending} loading={stockIn.isPending}>
            Stock in
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default function QuickActionsStrip({ businessId }: { businessId: string }) {
  const [stockInOpen, setStockInOpen] = useState(false);

  const actions: QuickAction[] = [
    { key: "new-sale", label: "New sale", icon: ShoppingCart, shortcut: "N", href: `/dashboard/b/${businessId}/invoices/new` },
    { key: "stock-in", label: "Stock in", icon: PackagePlus, shortcut: "S" },
    { key: "receive-payment", label: "Receive payment", icon: Wallet, shortcut: "P", href: `/dashboard/b/${businessId}/customers` },
    { key: "add-product", label: "Add product", icon: PlusCircle, shortcut: "A", href: `/dashboard/b/${businessId}/products/new` },
    { key: "add-expense", label: "Add expense", icon: Receipt, shortcut: "E", href: `/dashboard/b/${businessId}/expenses` },
  ];

  return (
    <>
      <div className="flex gap-2 overflow-x-auto pb-1 sm:gap-3">
        {actions.map((action) => (
          <Tooltip key={action.key}>
            <TooltipTrigger asChild>
              {action.href ? (
                <Link
                  href={action.href}
                  className="flex shrink-0 items-center gap-2 rounded-lg border border-border bg-white px-3.5 py-2.5 text-sm font-medium text-charcoal transition-colors hover:border-steel-blue hover:text-steel-blue dark:border-dark-border dark:bg-dark-surface dark:text-dark-text dark:hover:border-sky-accent dark:hover:text-sky-accent"
                >
                  <action.icon size={16} />
                  {action.label}
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={() => setStockInOpen(true)}
                  className="flex shrink-0 items-center gap-2 rounded-lg border border-border bg-white px-3.5 py-2.5 text-sm font-medium text-charcoal transition-colors hover:border-steel-blue hover:text-steel-blue dark:border-dark-border dark:bg-dark-surface dark:text-dark-text dark:hover:border-sky-accent dark:hover:text-sky-accent"
                >
                  <action.icon size={16} />
                  {action.label}
                </button>
              )}
            </TooltipTrigger>
            <TooltipContent>
              <kbd className="font-mono">{action.shortcut}</kbd>
            </TooltipContent>
          </Tooltip>
        ))}
      </div>
      <QuickStockInDialog businessId={businessId} open={stockInOpen} onOpenChange={setStockInOpen} />
    </>
  );
}
