"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  Ban,
  CheckCircle2,
  CircleDot,
  PackageCheck,
  Wallet,
} from "lucide-react";
import PageHeader from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import DetailSkeleton from "@/components/ui/skeleton-detail";
import ErrorState from "@/components/ui/error-state";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import MoneyInput from "@/components/ui/money-input";
import SuspendedGuard from "@/components/ui/suspended-guard";
import { useToast } from "@/components/ui/toast";
import { usePermissions } from "@/features/permissions/use-permissions";
import { usePurchase, useUpdatePurchaseStatus, useRecordPurchasePayment, useInvalidatePurchases } from "@/features/purchases/hooks";
import { getErrorMessage } from "@/api/errors";
import { formatMoney } from "@/utils/format";

const STATUS_LABEL: Record<string, string> = {
  ORDERED: "Ordered",
  RECEIVED: "Received",
  CANCELLED: "Cancelled",
};
const STATUS_VARIANT: Record<string, "outline" | "success" | "destructive"> = {
  ORDERED: "outline",
  RECEIVED: "success",
  CANCELLED: "destructive",
};

export default function PurchaseDetailPage() {
  const { businessId, id } = useParams<{ businessId: string; id: string }>();
  const { toast } = useToast();
  const { can } = usePermissions(businessId);

  const { data: purchase, isLoading, isError, refetch } = usePurchase(businessId, id);
  const updateStatus = useUpdatePurchaseStatus(businessId);
  const recordPayment = useRecordPurchasePayment(businessId);
  const invalidatePurchases = useInvalidatePurchases(businessId);

  const [receiveOpen, setReceiveOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [paymentAmount, setPaymentAmount] = useState<number | null>(null);

  const canEdit = can("purchases", "edit");

  if (isLoading) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Purchase" description="Loading…" />
        <DetailSkeleton />
      </div>
    );
  }

  if (isError || !purchase) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Purchase" description="Couldn't load this purchase." />
        <ErrorState onRetry={() => refetch()} />
      </div>
    );
  }

  const due = round2(purchase.total - purchase.amountPaid);
  const paidPercent = purchase.total > 0 ? Math.round((purchase.amountPaid / purchase.total) * 100) : 0;

  async function handleReceive() {
    try {
      await updateStatus.mutateAsync({ id, status: "RECEIVED" });
      invalidatePurchases();
      refetch();
      toast({ title: "Purchase received — stock updated", variant: "success" });
      setReceiveOpen(false);
    } catch (err) {
      toast({ title: getErrorMessage(err, "Couldn't receive this purchase"), variant: "error" });
    }
  }

  async function handleCancel() {
    try {
      await updateStatus.mutateAsync({ id, status: "CANCELLED" });
      invalidatePurchases();
      refetch();
      toast({ title: "Purchase cancelled", variant: "success" });
      setCancelOpen(false);
      setCancelReason("");
    } catch (err) {
      toast({ title: getErrorMessage(err, "Couldn't cancel this purchase"), variant: "error" });
    }
  }

  async function handlePayment() {
    if (!paymentAmount || paymentAmount <= 0) {
      toast({ title: "Enter an amount greater than 0", variant: "error" });
      return;
    }
    try {
      await recordPayment.mutateAsync({ id, amount: paymentAmount });
      invalidatePurchases();
      refetch();
      toast({ title: "Payment recorded", variant: "success" });
      setPaymentOpen(false);
      setPaymentAmount(null);
    } catch (err) {
      toast({ title: getErrorMessage(err, "Couldn't record payment"), variant: "error" });
    }
  }

  const timeline = [
    { icon: CircleDot, label: "Created", at: purchase.createdAt, color: "text-steel-blue dark:text-sky-accent" },
    ...(purchase.status === "RECEIVED" || purchase.status === "CANCELLED"
      ? [{ icon: PackageCheck, label: "Received — stock added", at: purchase.createdAt, color: "text-emerald-600 dark:text-emerald-400" }]
      : []),
    ...(purchase.status === "CANCELLED"
      ? [{ icon: Ban, label: "Cancelled", at: purchase.createdAt, color: "text-red-600 dark:text-red-400" }]
      : []),
    ...(purchase.paymentStatus === "PAID"
      ? [{ icon: CheckCircle2, label: "Fully paid", at: purchase.createdAt, color: "text-emerald-600 dark:text-emerald-400" }]
      : []),
  ];

  return (
    <div className="flex flex-col gap-6">
      <Link
        href={`/dashboard/b/${businessId}/purchases`}
        className="inline-flex w-fit items-center gap-1.5 text-sm text-muted-foreground hover:text-steel-blue dark:hover:text-sky-accent"
      >
        <ArrowLeft size={14} />
        Back to purchases
      </Link>

      <PageHeader
        title={purchase.purchaseNumber}
        description={`${new Date(purchase.createdAt).toLocaleDateString("en-US", { day: "numeric", month: "short", year: "numeric" })} · ${purchase.supplier.name}`}
      >
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={STATUS_VARIANT[purchase.status] ?? "outline"}>{STATUS_LABEL[purchase.status] ?? purchase.status}</Badge>
          {canEdit && purchase.status === "ORDERED" && (
            <SuspendedGuard>
              <Button size="sm" onClick={() => setReceiveOpen(true)} loading={updateStatus.isPending}>
                <PackageCheck size={14} />
                Receive
              </Button>
            </SuspendedGuard>
          )}
          {canEdit && purchase.status === "RECEIVED" && purchase.paymentStatus !== "PAID" && (
            <SuspendedGuard>
              <Button size="sm" variant="outline" onClick={() => setPaymentOpen(true)}>
                <Wallet size={14} />
                Record payment
              </Button>
            </SuspendedGuard>
          )}
          {canEdit && purchase.status !== "CANCELLED" && (
            <SuspendedGuard>
              <Button size="sm" variant="destructive" onClick={() => setCancelOpen(true)}>
                <Ban size={14} />
                Cancel
              </Button>
            </SuspendedGuard>
          )}
        </div>
      </PageHeader>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader><CardTitle className="text-xs font-medium text-muted-foreground">Total</CardTitle></CardHeader>
          <CardContent className="text-xl font-semibold">{formatMoney(purchase.total)}</CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-xs font-medium text-muted-foreground">Paid</CardTitle></CardHeader>
          <CardContent className="text-xl font-semibold text-emerald-600 dark:text-emerald-400">{formatMoney(purchase.amountPaid)}</CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-xs font-medium text-muted-foreground">Due</CardTitle></CardHeader>
          <CardContent className={`text-xl font-semibold ${due > 0 ? "text-red-600 dark:text-red-400" : ""}`}>{formatMoney(Math.max(0, due))}</CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-xs font-medium text-muted-foreground">Payment progress</CardTitle></CardHeader>
          <CardContent className="flex flex-col gap-2">
            <Progress value={paidPercent} />
            <p className="text-xs text-muted-foreground">{paidPercent}% paid</p>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader><CardTitle>Line items</CardTitle></CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[480px] text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-xs text-muted-foreground dark:border-dark-border">
                    <th className="py-2 pr-2">Product</th>
                    <th className="py-2 pr-2 text-right">Qty</th>
                    <th className="py-2 pr-2 text-right">Unit cost</th>
                    <th className="py-2 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {purchase.items.map((item) => (
                    <tr key={item.id} className="border-b border-border last:border-0 dark:border-dark-border">
                      <td className="py-2 pr-2">
                        <Link href={`/dashboard/b/${businessId}/products/${item.productId}`} className="hover:text-steel-blue dark:hover:text-sky-accent">
                          {item.product?.name ?? "Product"}
                        </Link>
                      </td>
                      <td className="py-2 pr-2 text-right tabular-nums">{item.quantity}</td>
                      <td className="py-2 pr-2 text-right tabular-nums">{formatMoney(item.unitCost)}</td>
                      <td className="py-2 text-right tabular-nums">{formatMoney(item.lineTotal)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <dl className="mt-4 flex flex-col gap-1.5 border-t border-border pt-4 text-sm dark:border-dark-border">
              <div className="flex justify-between"><dt className="text-muted-foreground">Subtotal</dt><dd>{formatMoney(purchase.subtotal)}</dd></div>
              <div className="flex justify-between"><dt className="text-muted-foreground">Discount</dt><dd>-{formatMoney(purchase.discount)}</dd></div>
              <div className="flex justify-between"><dt className="text-muted-foreground">Tax</dt><dd>{formatMoney(purchase.tax)}</dd></div>
              <div className="flex justify-between font-semibold"><dt>Total</dt><dd>{formatMoney(purchase.total)}</dd></div>
            </dl>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Status timeline</CardTitle></CardHeader>
          <CardContent>
            <div className="flex flex-col gap-4">
              {timeline.map((step, i) => (
                <div key={i} className="flex items-start gap-3">
                  <step.icon size={16} className={`mt-0.5 shrink-0 ${step.color}`} />
                  <div>
                    <p className="text-sm font-medium text-charcoal dark:text-dark-text">{step.label}</p>
                    <p className="text-xs text-muted-foreground">
                      {new Date(step.at).toLocaleString("en-US", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      <Dialog open={receiveOpen} onOpenChange={setReceiveOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Receive {purchase.purchaseNumber}?</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            Stock for every line will be added to inventory, and this purchase becomes payable on your supplier ledger.
          </p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setReceiveOpen(false)}>Not yet</Button>
            <Button onClick={handleReceive} loading={updateStatus.isPending}>Confirm receive</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={cancelOpen} onOpenChange={setCancelOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Cancel {purchase.purchaseNumber}?</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            {purchase.status === "RECEIVED"
              ? "Stock for every line will be reversed, and any unpaid balance removed from the supplier ledger."
              : "This order will no longer be expected — no stock or ledger effect since it hasn't been received."}
            {" "}This can&apos;t be undone.
          </p>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="purchase-cancel-reason">Reason</Label>
            <Input id="purchase-cancel-reason" value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} placeholder="Why this purchase is being cancelled" />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCancelOpen(false)}>Keep purchase</Button>
            <Button variant="destructive" onClick={handleCancel} disabled={!cancelReason.trim()} loading={updateStatus.isPending}>
              Cancel purchase
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={paymentOpen} onOpenChange={setPaymentOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Record payment — {purchase.purchaseNumber}</DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="purchase-payment-amount">Amount</Label>
            <div className="flex gap-2">
              <MoneyInput id="purchase-payment-amount" value={paymentAmount} onChange={setPaymentAmount} className="flex-1" />
              <Button type="button" variant="outline" onClick={() => setPaymentAmount(due)}>Pay in full</Button>
            </div>
            <p className="text-xs text-muted-foreground">Due: {formatMoney(due)}</p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPaymentOpen(false)}>Cancel</Button>
            <Button onClick={handlePayment} disabled={!paymentAmount || paymentAmount > due} loading={recordPayment.isPending}>
              Record payment
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
