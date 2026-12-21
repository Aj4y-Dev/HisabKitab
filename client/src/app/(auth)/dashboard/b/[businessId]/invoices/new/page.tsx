"use client";

import { useEffect, useRef, useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  CheckCircle2,
  HelpCircle,
  PlusCircle,
  Printer,
  Trash2,
  UserPlus,
} from "lucide-react";
import PageHeader from "@/components/ui/page-header";
import { usePageTitle } from "@/lib/use-page-title";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import MoneyInput from "@/components/ui/money-input";
import QuantityInput from "@/components/ui/quantity-input";
import Combobox, { type ComboboxOption } from "@/components/ui/combobox";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover";
import { Card, CardContent } from "@/components/ui/card";
import EmptyState from "@/components/ui/empty-state";
import SuspendedGuard from "@/components/ui/suspended-guard";
import { useSuspended } from "@/components/ui/global-error-effects";
import { useToast } from "@/components/ui/toast";
import { usePermissions } from "@/features/permissions/use-permissions";
import { useCustomersList, useCreateCustomer, useInvalidateCustomers } from "@/features/customers/hooks";
import CustomerForm from "@/features/customers/components/customer-form";
import ProductSearchBar from "@/features/invoices/components/product-search-bar";
import { useCreateInvoice, type InvoiceLineInput, type CreateInvoiceInput } from "@/features/invoices/hooks";
import { getErrorCode, getErrorMessage } from "@/api/errors";
import { formatMoney } from "@/utils/format";
import type { Product } from "@/api/generated/models/product";

interface CartLine {
  key: string;
  productId: string;
  name: string;
  sku: string;
  unit: string;
  currentStock: number;
  taxRate: number;
  unitPrice: number;
  quantity: number;
  discountMode: "amount" | "percent";
  discountValue: number;
}

const PAYMENT_METHODS: { value: string; label: string }[] = [
  { value: "CASH", label: "Cash" },
  { value: "CREDIT", label: "Credit (Khata)" },
  { value: "ESEWA", label: "eSewa" },
  { value: "KHALTI", label: "Khalti" },
  { value: "BANK_TRANSFER", label: "Bank transfer" },
  { value: "CARD", label: "Card" },
];

function draftKey(businessId: string) {
  return `hisabkitab-pos-draft-${businessId}`;
}

interface DraftState {
  cart: CartLine[];
  customerId: string | null;
  paymentMethod: string;
  invoiceDiscountMode: "amount" | "percent";
  invoiceDiscountValue: number;
  notes: string;
}

function lineDiscountAmount(line: CartLine): number {
  const base = line.unitPrice * line.quantity;
  return line.discountMode === "amount" ? line.discountValue : round2((base * line.discountValue) / 100);
}
function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
function lineTaxable(line: CartLine): number {
  return Math.max(0, line.unitPrice * line.quantity - lineDiscountAmount(line));
}
function lineTax(line: CartLine): number {
  return round2(lineTaxable(line) * (line.taxRate / 100));
}
function lineTotal(line: CartLine): number {
  return round2(lineTaxable(line) + lineTax(line));
}

export default function NewSalePage() {
  usePageTitle("New sale");
  const { businessId } = useParams<{ businessId: string }>();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { toast } = useToast();
  const { can } = usePermissions(businessId);
  const canEditPrice = can("invoices", "edit_price");
  const { suspended } = useSuspended();

  const { data: customers } = useCustomersList(businessId);
  const createCustomer = useCreateCustomer(businessId);
  const invalidateCustomers = useInvalidateCustomers(businessId);
  const createInvoice = useCreateInvoice(businessId);

  const searchInputRef = useRef<HTMLInputElement>(null);

  const [cart, setCart] = useState<CartLine[]>([]);
  const [customerId, setCustomerId] = useState<string | null>(null);
  const [paymentMethod, setPaymentMethod] = useState("CASH");
  const [invoiceDiscountMode, setInvoiceDiscountMode] = useState<"amount" | "percent">("amount");
  const [invoiceDiscountValue, setInvoiceDiscountValue] = useState(0);
  const [notes, setNotes] = useState("");
  const [amountTendered, setAmountTendered] = useState<number | null>(null);
  const [cashReceivedNow, setCashReceivedNow] = useState<number | null>(null);
  const [quickCreateOpen, setQuickCreateOpen] = useState(false);
  const [resumePrompt, setResumePrompt] = useState<DraftState | null>(null);
  const [successInvoice, setSuccessInvoice] = useState<{ id: string; invoiceNumber: string; total: number } | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);

  // Load a previously-abandoned draft, or a ?customerId= from a "New sale" link elsewhere.
  useEffect(() => {
    const raw = localStorage.getItem(draftKey(businessId));
    if (raw) {
      try {
        const draft = JSON.parse(raw) as DraftState;
        if (draft.cart?.length) {
          // eslint-disable-next-line react-hooks/set-state-in-effect
          setResumePrompt(draft);
        }
      } catch {
        // corrupt draft — ignore
      }
    }
    const prefillCustomer = searchParams.get("customerId");
    if (prefillCustomer) setCustomerId(prefillCustomer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [businessId]);

  // Persist the draft (debounced via a simple effect) whenever the cart is non-empty.
  useEffect(() => {
    if (cart.length === 0) {
      localStorage.removeItem(draftKey(businessId));
      return;
    }
    const draft: DraftState = { cart, customerId, paymentMethod, invoiceDiscountMode, invoiceDiscountValue, notes };
    const handle = setTimeout(() => localStorage.setItem(draftKey(businessId), JSON.stringify(draft)), 300);
    return () => clearTimeout(handle);
  }, [cart, customerId, paymentMethod, invoiceDiscountMode, invoiceDiscountValue, notes, businessId]);

  // Keyboard shortcuts: / focus search, F9 / Ctrl+Enter issue. Suppressed
  // entirely while a dialog (quick-create customer, resume-draft prompt) is
  // open — otherwise Ctrl+Enter typed to submit that dialog's form would
  // bubble up and issue the sale underneath it instead.
  const anyDialogOpen = quickCreateOpen || !!resumePrompt;
  useEffect(() => {
    if (anyDialogOpen) return;
    function handleKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement;
      const isTyping = target.tagName === "INPUT" || target.tagName === "TEXTAREA";
      if (e.key === "/" && !isTyping) {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === "F9" || (e.key === "Enter" && (e.ctrlKey || e.metaKey))) {
        e.preventDefault();
        // Suspended workspace: the Issue button is disabled via
        // SuspendedGuard, but that only blocks clicks on the DOM node
        // itself — this global listener needs its own check so F9/
        // Ctrl+Enter doesn't fire a doomed request anyway.
        if (suspended) return;
        void handleIssue();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cart, customerId, paymentMethod, invoiceDiscountMode, invoiceDiscountValue, cashReceivedNow, anyDialogOpen, suspended]);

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
          currentStock: product.currentStock,
          taxRate: product.taxRate,
          unitPrice: product.sellingPrice,
          quantity: 1,
          discountMode: "amount",
          discountValue: 0,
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

  const subtotal = round2(cart.reduce((s, l) => s + lineTaxable(l), 0));
  const taxTotal = round2(cart.reduce((s, l) => s + lineTax(l), 0));
  const invoiceDiscountAmount = invoiceDiscountMode === "amount" ? invoiceDiscountValue : round2((subtotal * invoiceDiscountValue) / 100);
  const grandTotal = Math.max(0, round2(subtotal + taxTotal - invoiceDiscountAmount));

  const isCredit = paymentMethod === "CREDIT";
  const selectedCustomer = customers?.find((c) => c.id === customerId) ?? null;
  const changeDue = amountTendered !== null ? round2(amountTendered - grandTotal) : null;

  async function loadCustomerOptions(query: string): Promise<ComboboxOption[]> {
    const q = query.toLowerCase();
    return (customers ?? [])
      .filter((c) => c.name.toLowerCase().includes(q) || c.phone.includes(q))
      .slice(0, 10)
      .map((c) => ({ value: c.id, label: `${c.name} (${c.phone || "no phone"})` }));
  }

  function buildItems(): InvoiceLineInput[] {
    return cart.map((l) => ({
      productId: l.productId,
      quantity: l.quantity,
      unitPrice: l.unitPrice,
      discount: lineDiscountAmount(l),
    }));
  }

  async function submitInvoice(status: "DRAFT" | "ISSUED", andPrint: "a4" | "receipt" | null) {
    if (cart.length === 0) {
      toast({ title: "Add at least one item", variant: "error" });
      return;
    }
    if (isCredit && !customerId) {
      toast({ title: "A customer is required for a credit sale", variant: "error" });
      return;
    }
    try {
      const result = await createInvoice.mutateAsync({
        customerId: customerId ?? undefined,
        paymentMethod: paymentMethod as CreateInvoiceInput["paymentMethod"],
        invoiceDiscount: invoiceDiscountAmount,
        notes,
        status,
        items: buildItems(),
        cashReceivedNow: isCredit ? (cashReceivedNow ?? 0) : undefined,
      });
      localStorage.removeItem(draftKey(businessId));
      if (result.warnings?.length) {
        setWarnings(result.warnings);
        toast({ title: "Sale saved with a warning", description: result.warnings[0], variant: "warning" });
      }
      if (status === "DRAFT") {
        toast({ title: "Saved as draft", variant: "success" });
        router.push(`/dashboard/b/${businessId}/invoices/${result.id}`);
        return;
      }
      setSuccessInvoice({ id: result.id, invoiceNumber: result.invoiceNumber, total: result.total });
      if (andPrint) window.open(`/print/invoices/${businessId}/${result.id}/${andPrint}`, "_blank");
    } catch (err) {
      if (getErrorCode(err) === "PLAN_LIMIT_REACHED") return;
      toast({ title: getErrorMessage(err, "Couldn't save this sale"), variant: "error" });
    }
  }

  async function handleIssue() {
    await submitInvoice("ISSUED", null);
  }

  function resetForNewSale() {
    setCart([]);
    setCustomerId(null);
    setPaymentMethod("CASH");
    setInvoiceDiscountMode("amount");
    setInvoiceDiscountValue(0);
    setNotes("");
    setAmountTendered(null);
    setCashReceivedNow(null);
    setSuccessInvoice(null);
    setWarnings([]);
    searchInputRef.current?.focus();
  }

  if (successInvoice) {
    return (
      <div className="mx-auto flex max-w-md flex-col items-center gap-4 py-16 text-center">
        <CheckCircle2 size={48} className="text-emerald-500" />
        <h1 className="text-xl font-semibold text-charcoal dark:text-dark-text">Sale complete</h1>
        <p className="text-sm text-muted-foreground dark:text-dark-muted">
          {successInvoice.invoiceNumber} — {formatMoney(successInvoice.total)}
        </p>
        <div className="flex flex-wrap items-center justify-center gap-2">
          <a href={`/print/invoices/${businessId}/${successInvoice.id}/a4`} target="_blank" rel="noreferrer" className={buttonVariants({ variant: "outline" })}>
            <Printer size={16} />
            Print A4
          </a>
          <a href={`/print/invoices/${businessId}/${successInvoice.id}/receipt`} target="_blank" rel="noreferrer" className={buttonVariants({ variant: "outline" })}>
            <Printer size={16} />
            Print receipt
          </a>
          <Button onClick={resetForNewSale}>
            <PlusCircle size={16} />
            New sale
          </Button>
        </div>
        <Link href={`/dashboard/b/${businessId}/invoices/${successInvoice.id}`} className="text-sm text-steel-blue hover:underline dark:text-sky-accent">
          View invoice
        </Link>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6 pb-20 lg:pb-0">
      <PageHeader title="New sale" description="Ring up a sale and issue the invoice.">
        <Popover>
          <PopoverTrigger asChild>
            <Button variant="ghost" size="icon-sm" aria-label="Keyboard shortcuts">
              <HelpCircle size={16} />
            </Button>
          </PopoverTrigger>
          <PopoverContent align="end" className="w-64 text-sm">
            <dl className="flex flex-col gap-1.5">
              <div className="flex justify-between"><dt>Focus search</dt><dd><kbd className="font-mono">/</kbd></dd></div>
              <div className="flex justify-between"><dt>Add result</dt><dd><kbd className="font-mono">Enter</kbd></dd></div>
              <div className="flex justify-between"><dt>Clear search</dt><dd><kbd className="font-mono">Esc</kbd></dd></div>
              <div className="flex justify-between"><dt>Issue sale</dt><dd><kbd className="font-mono">F9</kbd> / <kbd className="font-mono">Ctrl+Enter</kbd></dd></div>
            </dl>
          </PopoverContent>
        </Popover>
      </PageHeader>

      {warnings.length > 0 && (
        <div className="rounded-lg border border-marigold/40 bg-marigold-light/30 px-4 py-2 text-sm text-warning dark:bg-marigold/10">
          {warnings.join(" ")}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
        {/* Left: items */}
        <div className="flex flex-col gap-4">
          <ProductSearchBar businessId={businessId} onAdd={addProduct} inputRef={searchInputRef} />

          {cart.length === 0 ? (
            <EmptyState icon={PlusCircle} title="No items yet" description="Search above or scan a barcode to add products." />
          ) : (
            <div className="flex flex-col gap-3">
              {cart.map((line) => {
                const exceedsStock = line.quantity > line.currentStock;
                return (
                  <Card key={line.key}>
                    <CardContent className="flex flex-col gap-3">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="font-medium text-charcoal dark:text-dark-text">{line.name}</p>
                          <p className="font-mono text-xs text-muted-foreground dark:text-dark-muted">{line.sku} · {line.unit}</p>
                        </div>
                        <Button variant="ghost" size="icon-sm" aria-label="Remove line" onClick={() => removeLine(line.key)}>
                          <Trash2 size={14} />
                        </Button>
                      </div>
                      <div className="flex flex-wrap items-end gap-3">
                        <div className="flex flex-col gap-1">
                          <Label className="text-xs">Unit price</Label>
                          {canEditPrice ? (
                            <MoneyInput value={line.unitPrice} onChange={(v) => updateLine(line.key, { unitPrice: v ?? 0 })} className="w-32" />
                          ) : (
                            <p className="flex h-8 items-center text-sm tabular-nums">{formatMoney(line.unitPrice)}</p>
                          )}
                        </div>
                        <div className="flex flex-col gap-1">
                          <Label className="text-xs">Quantity</Label>
                          <QuantityInput value={line.quantity} onChange={(v) => updateLine(line.key, { quantity: v })} min={1} />
                        </div>
                        <div className="flex flex-col gap-1">
                          <Label className="text-xs">Discount</Label>
                          <div className="flex gap-1">
                            <Input
                              type="number"
                              value={line.discountValue || ""}
                              onChange={(e) => updateLine(line.key, { discountValue: Number(e.target.value) || 0 })}
                              className="w-20"
                              placeholder="0"
                            />
                            <Select value={line.discountMode} onValueChange={(v) => updateLine(line.key, { discountMode: v as "amount" | "percent" })}>
                              <SelectTrigger className="w-16"><SelectValue /></SelectTrigger>
                              <SelectContent>
                                <SelectItem value="amount">Rs</SelectItem>
                                <SelectItem value="percent">%</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                        </div>
                        <div className="ml-auto text-right">
                          <p className="text-xs text-muted-foreground dark:text-dark-muted">Line total</p>
                          <p className="font-semibold tabular-nums">{formatMoney(lineTotal(line))}</p>
                        </div>
                      </div>
                      {exceedsStock && (
                        <p className="text-xs font-medium text-warning dark:text-marigold">
                          Only {line.currentStock} in stock — selling more than what&apos;s on hand.
                        </p>
                      )}
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: customer, payment, summary */}
        <div className="flex flex-col gap-4">
          <Card>
            <CardContent className="flex flex-col gap-4">
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="invoice-customer">Customer</Label>
                  <SuspendedGuard>
                    <Button variant="ghost" size="icon-xs" aria-label="New customer" onClick={() => setQuickCreateOpen(true)}>
                      <UserPlus size={14} />
                    </Button>
                  </SuspendedGuard>
                </div>
                <Combobox
                  id="invoice-customer"
                  value={selectedCustomer ? { value: selectedCustomer.id, label: selectedCustomer.name } : null}
                  onChange={(opt) => setCustomerId(opt?.value ?? null)}
                  loadOptions={loadCustomerOptions}
                  placeholder="Walk-in customer"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="invoice-discount">Invoice discount</Label>
                <div className="flex gap-2">
                  <Input
                    id="invoice-discount"
                    type="number"
                    value={invoiceDiscountValue || ""}
                    onChange={(e) => setInvoiceDiscountValue(Number(e.target.value) || 0)}
                    placeholder="0"
                    className="flex-1"
                  />
                  <Select value={invoiceDiscountMode} onValueChange={(v) => setInvoiceDiscountMode(v as "amount" | "percent")}>
                    <SelectTrigger className="w-20"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="amount">Rs</SelectItem>
                      <SelectItem value="percent">%</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="flex flex-col gap-1 border-t border-border pt-3 text-sm dark:border-dark-border">
                <div className="flex justify-between"><span className="text-muted-foreground dark:text-dark-muted">Subtotal</span><span>{formatMoney(subtotal)}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground dark:text-dark-muted">Discount</span><span>-{formatMoney(invoiceDiscountAmount)}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground dark:text-dark-muted">Tax</span><span>{formatMoney(taxTotal)}</span></div>
                <div className="flex justify-between text-base font-semibold"><span>Total</span><span>{formatMoney(grandTotal)}</span></div>
                <p className="text-xs text-muted-foreground dark:text-dark-muted">Estimate — final amounts calculated when saved.</p>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="flex flex-col gap-3">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="payment-method-select">Payment</Label>
                <Select value={paymentMethod} onValueChange={setPaymentMethod}>
                  <SelectTrigger id="payment-method-select" className="w-full"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {PAYMENT_METHODS.map((m) => (
                      <SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {paymentMethod === "CASH" ? (
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="amount-tendered">Amount tendered</Label>
                  <MoneyInput id="amount-tendered" value={amountTendered} onChange={setAmountTendered} />
                  {changeDue !== null && (
                    <p className={`text-sm font-medium ${changeDue < 0 ? "text-red-500 dark:text-red-400" : "text-emerald-600 dark:text-emerald-400"}`}>
                      {changeDue < 0 ? `Short by ${formatMoney(-changeDue)}` : `Change: ${formatMoney(changeDue)}`}
                    </p>
                  )}
                </div>
              ) : isCredit ? (
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="cash-received-now">Paid now (optional)</Label>
                  <MoneyInput id="cash-received-now" value={cashReceivedNow} onChange={setCashReceivedNow} />
                  <p className="text-xs text-muted-foreground dark:text-dark-muted">
                    To khata: {formatMoney(Math.max(0, grandTotal - (cashReceivedNow ?? 0)))}
                  </p>
                </div>
              ) : null}

              <div className="flex flex-col gap-2 pt-1">
                <SuspendedGuard>
                  <Button onClick={handleIssue} loading={createInvoice.isPending} disabled={cart.length === 0}>
                    Issue (F9)
                  </Button>
                </SuspendedGuard>
                <SuspendedGuard>
                  <Button variant="outline" onClick={() => submitInvoice("ISSUED", "a4")} disabled={cart.length === 0 || createInvoice.isPending}>
                    Issue and print
                  </Button>
                </SuspendedGuard>
                <SuspendedGuard>
                  <Button variant="ghost" onClick={() => submitInvoice("DRAFT", null)} disabled={cart.length === 0 || createInvoice.isPending}>
                    Save as draft
                  </Button>
                </SuspendedGuard>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Sticky checkout bar — mobile only. On lg+ the right column's own
          Payment card is already on-screen next to the cart; below lg it
          sits beneath a potentially long item list, so the total + primary
          action stay reachable without scrolling past the whole cart. */}
      <div className="fixed inset-x-0 bottom-0 z-20 flex items-center justify-between gap-3 border-t border-border bg-background px-4 py-3 shadow-[0_-2px_8px_rgba(0,0,0,0.06)] lg:hidden dark:border-dark-border dark:bg-dark-surface">
        <div className="min-w-0">
          <p className="text-xs text-muted-foreground dark:text-dark-muted">Total</p>
          <p className="truncate text-base font-semibold">{formatMoney(grandTotal)}</p>
        </div>
        <SuspendedGuard>
          <Button onClick={handleIssue} loading={createInvoice.isPending} disabled={cart.length === 0}>
            Issue (F9)
          </Button>
        </SuspendedGuard>
      </div>

      <Dialog open={quickCreateOpen} onOpenChange={setQuickCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>New customer</DialogTitle>
          </DialogHeader>
          <CustomerForm
            guardNavigation={false}
            isSubmitting={createCustomer.isPending}
            onCancel={() => setQuickCreateOpen(false)}
            onSubmit={async (values) => {
              const customer = await createCustomer.mutateAsync(values);
              invalidateCustomers();
              setCustomerId(customer.id);
              setQuickCreateOpen(false);
              toast({ title: "Customer added", variant: "success" });
            }}
          />
        </DialogContent>
      </Dialog>

      <Dialog open={!!resumePrompt} onOpenChange={(o) => !o && setResumePrompt(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Resume unsaved sale?</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground dark:text-dark-muted">
            You have {resumePrompt?.cart.length} item{resumePrompt && resumePrompt.cart.length === 1 ? "" : "s"} from a sale that wasn&apos;t saved.
          </p>
          <div className="flex gap-3">
            <Button
              className="flex-1"
              onClick={() => {
                if (resumePrompt) {
                  setCart(resumePrompt.cart);
                  setCustomerId(resumePrompt.customerId);
                  setPaymentMethod(resumePrompt.paymentMethod);
                  setInvoiceDiscountMode(resumePrompt.invoiceDiscountMode);
                  setInvoiceDiscountValue(resumePrompt.invoiceDiscountValue);
                  setNotes(resumePrompt.notes);
                }
                setResumePrompt(null);
              }}
            >
              Resume
            </Button>
            <Button
              variant="outline"
              className="flex-1"
              onClick={() => {
                localStorage.removeItem(draftKey(businessId));
                setResumePrompt(null);
              }}
            >
              Discard
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
