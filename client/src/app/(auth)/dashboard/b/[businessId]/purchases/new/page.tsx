"use client";

import { useEffect, useRef, useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  PlusCircle,
  Trash2,
  UserPlus,
} from "lucide-react";
import PageHeader from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import MoneyInput from "@/components/ui/money-input";
import QuantityInput from "@/components/ui/quantity-input";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import Combobox, { type ComboboxOption } from "@/components/ui/combobox";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Card, CardContent } from "@/components/ui/card";
import EmptyState from "@/components/ui/empty-state";
import SuspendedGuard from "@/components/ui/suspended-guard";
import { useToast } from "@/components/ui/toast";
import { customInstance } from "@/api/axios-instance";
import { useSuppliersList, useCreateSupplier } from "@/features/suppliers/hooks";
import SupplierForm from "@/features/suppliers/components/supplier-form";
import ProductSearchBar from "@/features/invoices/components/product-search-bar";
import { useCreatePurchase } from "@/features/purchases/hooks";
import { getErrorMessage } from "@/api/errors";
import { formatMoney } from "@/utils/format";
import type { Product } from "@/api/generated/models/product";

interface CartLine {
  key: string;
  productId: string;
  name: string;
  sku: string;
  unit: string;
  lastCost: number;
  quantity: number;
  unitCost: number;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export default function NewPurchasePage() {
  const { businessId } = useParams<{ businessId: string }>();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { toast } = useToast();

  const searchInputRef = useRef<HTMLInputElement>(null);
  const { data: suppliers } = useSuppliersList(businessId, { page: 1, limit: 100, status: "ACTIVE" });
  const createSupplier = useCreateSupplier(businessId);
  const createPurchase = useCreatePurchase(businessId);

  const [cart, setCart] = useState<CartLine[]>([]);
  const [supplierId, setSupplierId] = useState<string | null>(searchParams.get("supplierId"));
  const [purchaseDate, setPurchaseDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [discount, setDiscount] = useState(0);
  const [markReceived, setMarkReceived] = useState(true);
  const [initialPayment, setInitialPayment] = useState<number | null>(null);
  const [quickCreateOpen, setQuickCreateOpen] = useState(false);

  // Prefill from the low-stock page's "Create purchase (N)" action.
  useEffect(() => {
    const productIds = searchParams.get("productIds")?.split(",").filter(Boolean) ?? [];
    const quantities = searchParams.get("quantities")?.split(",").map(Number) ?? [];
    if (productIds.length === 0) return;
    (async () => {
      const lines: CartLine[] = [];
      for (let i = 0; i < productIds.length; i++) {
        try {
          const product = await customInstance<Product>({
            url: `/businesses/${businessId}/products/${productIds[i]}`,
            method: "GET",
          });
          lines.push({
            key: product.id,
            productId: product.id,
            name: product.name,
            sku: product.sku,
            unit: product.unit,
            lastCost: product.purchasePrice,
            quantity: quantities[i] || 1,
            unitCost: product.purchasePrice,
          });
        } catch {
          // Product may have been removed since — skip it.
        }
      }
      if (lines.length) setCart(lines);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [businessId]);

  function addProduct(product: Product) {
    setCart((prev) => {
      const existing = prev.find((l) => l.productId === product.id);
      if (existing) {
        return prev.map((l) => (l.productId === product.id ? { ...l, quantity: l.quantity + 1 } : l));
      }
      return [
        ...prev,
        {
          key: product.id,
          productId: product.id,
          name: product.name,
          sku: product.sku,
          unit: product.unit,
          lastCost: product.purchasePrice,
          quantity: 1,
          unitCost: product.purchasePrice,
        },
      ];
    });
  }

  function updateLine(key: string, patch: Partial<CartLine>) {
    setCart((prev) => prev.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  }
  function removeLine(key: string) {
    setCart((prev) => prev.filter((l) => l.key !== key));
  }

  const subtotal = round2(cart.reduce((s, l) => s + l.quantity * l.unitCost, 0));
  const tax = round2(subtotal * 0.13);
  const total = round2(Math.max(0, subtotal + tax - discount));
  const selectedSupplier = suppliers?.data.find((s) => s.id === supplierId) ?? null;

  async function loadSupplierOptions(query: string): Promise<ComboboxOption[]> {
    const q = query.toLowerCase();
    return (suppliers?.data ?? [])
      .filter((s) => s.name.toLowerCase().includes(q) || s.company.toLowerCase().includes(q))
      .slice(0, 10)
      .map((s) => ({ value: s.id, label: s.name }));
  }

  async function handleSubmit(status: "ORDERED" | "RECEIVED") {
    if (!supplierId) {
      toast({ title: "Pick a supplier", variant: "error" });
      return;
    }
    if (cart.length === 0) {
      toast({ title: "Add at least one item", variant: "error" });
      return;
    }
    try {
      const purchase = await createPurchase.mutateAsync({
        supplierId,
        purchaseDate: new Date(purchaseDate).toISOString(),
        tax,
        discount,
        initialPaymentAmount: status === "RECEIVED" ? initialPayment ?? undefined : undefined,
        items: cart.map((l) => ({ productId: l.productId, quantity: l.quantity, unitCost: l.unitCost })),
        status,
      });
      toast({ title: status === "RECEIVED" ? "Purchase received" : "Purchase order created", variant: "success" });
      router.push(`/dashboard/b/${businessId}/purchases/${purchase.id}`);
    } catch (err) {
      toast({ title: getErrorMessage(err, "Couldn't save this purchase"), variant: "error" });
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="New purchase" description="Order stock from a supplier." />

      <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
        {/* Left: items */}
        <div className="flex flex-col gap-4">
          <ProductSearchBar businessId={businessId} onAdd={addProduct} inputRef={searchInputRef} />

          {cart.length === 0 ? (
            <EmptyState icon={PlusCircle} title="No items yet" description="Search above to add products to this order." />
          ) : (
            <div className="flex flex-col gap-3">
              {cart.map((line) => {
                const costWarning = line.unitCost > line.lastCost * 1.2;
                return (
                  <Card key={line.key}>
                    <CardContent className="flex flex-col gap-3">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="font-medium text-charcoal dark:text-dark-text">{line.name}</p>
                          <p className="font-mono text-xs text-muted-foreground">{line.sku} · {line.unit}</p>
                        </div>
                        <Button variant="ghost" size="icon-sm" aria-label="Remove line" onClick={() => removeLine(line.key)}>
                          <Trash2 size={14} />
                        </Button>
                      </div>
                      <div className="flex flex-wrap items-end gap-3">
                        <div className="flex flex-col gap-1">
                          <Label className="text-xs">Quantity</Label>
                          <QuantityInput value={line.quantity} onChange={(v) => updateLine(line.key, { quantity: v })} min={1} />
                        </div>
                        <div className="flex flex-col gap-1">
                          <Label className="text-xs">Unit cost</Label>
                          <MoneyInput value={line.unitCost} onChange={(v) => updateLine(line.key, { unitCost: v ?? 0 })} className="w-32" />
                        </div>
                        <div className="ml-auto text-right">
                          <p className="text-xs text-muted-foreground">Line total</p>
                          <p className="font-semibold tabular-nums">{formatMoney(round2(line.quantity * line.unitCost))}</p>
                        </div>
                      </div>
                      {costWarning && (
                        <p className="flex items-center gap-1.5 text-xs font-medium text-warning dark:text-marigold">
                          <AlertTriangle size={13} />
                          This is {Math.round((line.unitCost / line.lastCost - 1) * 100)}% higher than the last cost ({formatMoney(line.lastCost)}).
                        </p>
                      )}
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: supplier, totals, actions */}
        <div className="flex flex-col gap-4">
          <Card>
            <CardContent className="flex flex-col gap-4">
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="purchase-supplier">Supplier</Label>
                  <Button variant="ghost" size="icon-xs" aria-label="New supplier" onClick={() => setQuickCreateOpen(true)}>
                    <UserPlus size={14} />
                  </Button>
                </div>
                <Combobox
                  id="purchase-supplier"
                  value={selectedSupplier ? { value: selectedSupplier.id, label: selectedSupplier.name } : null}
                  onChange={(opt) => setSupplierId(opt?.value ?? null)}
                  loadOptions={loadSupplierOptions}
                  placeholder="Pick a supplier"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="purchase-date">Purchase date</Label>
                <Input id="purchase-date" type="date" value={purchaseDate} onChange={(e) => setPurchaseDate(e.target.value)} />
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="purchase-discount">Discount</Label>
                <MoneyInput id="purchase-discount" value={discount} onChange={(v) => setDiscount(v ?? 0)} />
              </div>

              <div className="flex flex-col gap-1 border-t border-border pt-3 text-sm dark:border-dark-border">
                <div className="flex justify-between"><span className="text-muted-foreground">Subtotal</span><span>{formatMoney(subtotal)}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Discount</span><span>-{formatMoney(discount)}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Tax (13%)</span><span>{formatMoney(tax)}</span></div>
                <div className="flex justify-between text-base font-semibold"><span>Total</span><span>{formatMoney(total)}</span></div>
                <p className="text-xs text-muted-foreground">Estimate — final amounts calculated when saved.</p>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <div>
                  <Label>Mark as received now</Label>
                  <p className="text-xs text-muted-foreground">Adds stock immediately. Leave off to keep it as an order.</p>
                </div>
                <Switch checked={markReceived} onCheckedChange={setMarkReceived} aria-label="Mark as received now" />
              </div>

              {markReceived && (
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="initial-payment">Paid now (optional)</Label>
                  <MoneyInput id="initial-payment" value={initialPayment} onChange={setInitialPayment} />
                </div>
              )}

              <div className="flex flex-col gap-2 pt-1">
                <SuspendedGuard>
                  <Button onClick={() => handleSubmit(markReceived ? "RECEIVED" : "ORDERED")} loading={createPurchase.isPending} disabled={cart.length === 0}>
                    {markReceived ? "Save and receive" : "Save as order"}
                  </Button>
                </SuspendedGuard>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      <Dialog open={quickCreateOpen} onOpenChange={setQuickCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>New supplier</DialogTitle>
          </DialogHeader>
          <SupplierForm
            guardNavigation={false}
            isSubmitting={createSupplier.isPending}
            onCancel={() => setQuickCreateOpen(false)}
            onSubmit={async (values) => {
              const supplier = await createSupplier.mutateAsync(values);
              setSupplierId(supplier.id);
              setQuickCreateOpen(false);
              toast({ title: "Supplier added", variant: "success" });
            }}
          />
        </DialogContent>
      </Dialog>
    </div>
  );
}
