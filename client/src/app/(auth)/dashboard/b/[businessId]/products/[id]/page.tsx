"use client";

import { useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Ban, History, PackageMinus, PackagePlus, Pencil, Settings2, Trash2 } from "lucide-react";
import PageHeader from "@/components/ui/page-header";
import { Button, buttonVariants } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import DetailSkeleton from "@/components/ui/skeleton-detail";
import ErrorState from "@/components/ui/error-state";
import EmptyState from "@/components/ui/empty-state";
import ConfirmDialog from "@/components/ui/confirm-dialog";
import SuspendedGuard from "@/components/ui/suspended-guard";
import { useToast } from "@/components/ui/toast";
import { usePermissions } from "@/features/permissions/use-permissions";
import { useProduct, useInvalidateProducts } from "@/features/products/hooks";
import { useProductStockHistory } from "@/features/stock/hooks";
import { StockInDialog, StockOutDialog, AdjustmentDialog } from "@/features/stock/components/stock-dialogs";
import { customInstance } from "@/api/axios-instance";
import { getErrorMessage } from "@/api/errors";
import { formatMoney } from "@/utils/format";

const STATUS_LABEL: Record<string, string> = {
  ACTIVE: "Active",
  INACTIVE: "Inactive",
  DISCONTINUED: "Discontinued",
};

const TXN_LABEL: Record<string, string> = {
  STOCK_IN: "Stock in",
  STOCK_OUT: "Stock out",
  SALE: "Sale",
  RETURN: "Return",
  ADJUSTMENT: "Adjustment",
};

function timeAgo(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

export default function ProductDetailPage() {
  const { businessId, id } = useParams<{ businessId: string; id: string }>();
  const router = useRouter();
  const { toast } = useToast();
  const { can } = usePermissions(businessId);
  const { data: product, isLoading, isError, refetch } = useProduct(businessId, id);
  const { data: history, isLoading: historyLoading } = useProductStockHistory(businessId, id, { limit: 20 });
  const invalidateProducts = useInvalidateProducts(businessId);

  const [dialog, setDialog] = useState<"in" | "out" | "adjust" | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const canEdit = can("products", "edit");
  const canDelete = can("products", "delete");
  const canRecordStock = can("stock", "create");

  async function handleDelete() {
    try {
      await customInstance({ url: `/businesses/${businessId}/products/${id}`, method: "DELETE" });
      invalidateProducts();
      toast({ title: "Product deleted", variant: "success" });
      router.push(`/dashboard/b/${businessId}/products`);
    } catch (err) {
      toast({ title: getErrorMessage(err, "Couldn't delete product"), variant: "error" });
    }
  }

  async function handleToggleActive(newStatus: "ACTIVE" | "INACTIVE") {
    try {
      await customInstance({ url: `/businesses/${businessId}/products/${id}`, method: "PATCH", data: { status: newStatus } });
      invalidateProducts();
      refetch();
      toast({ title: newStatus === "ACTIVE" ? "Product reactivated" : "Product deactivated", variant: "success" });
    } catch (err) {
      toast({ title: getErrorMessage(err, "Couldn't update product"), variant: "error" });
    }
  }

  if (isLoading) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Product" description="Loading…" />
        <DetailSkeleton />
      </div>
    );
  }

  if (isError || !product) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Product" description="Couldn't load this product." />
        <ErrorState onRetry={() => refetch()} />
      </div>
    );
  }

  const margin = product.sellingPrice - product.purchasePrice;
  const marginPercent = product.sellingPrice > 0 ? Math.round((margin / product.sellingPrice) * 100) : 0;
  const isOut = product.currentStock === 0;
  const isLow = !isOut && product.currentStock <= product.minStock;

  return (
    <div className="flex flex-col gap-6">
      <Link
        href={`/dashboard/b/${businessId}/products`}
        className="inline-flex w-fit items-center gap-1.5 text-sm text-muted-foreground hover:text-steel-blue dark:text-dark-muted dark:hover:text-sky-accent"
      >
        <ArrowLeft size={14} />
        Back to products
      </Link>

      <PageHeader title={product.name} description={`${product.sku} · ${product.category?.name ?? "No category"}`}>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={product.status === "ACTIVE" ? "success" : product.status === "DISCONTINUED" ? "destructive" : "outline"}>
            {STATUS_LABEL[product.status] ?? product.status}
          </Badge>
          {canRecordStock && (
            <SuspendedGuard>
              <Button variant="outline" size="sm" onClick={() => setDialog("in")}>
                <PackagePlus size={14} />
                Stock in
              </Button>
            </SuspendedGuard>
          )}
          {canRecordStock && (
            <SuspendedGuard>
              <Button variant="outline" size="sm" onClick={() => setDialog("out")}>
                <PackageMinus size={14} />
                Stock out
              </Button>
            </SuspendedGuard>
          )}
          {canRecordStock && (
            <SuspendedGuard>
              <Button variant="outline" size="sm" onClick={() => setDialog("adjust")}>
                <Settings2 size={14} />
                Adjust
              </Button>
            </SuspendedGuard>
          )}
          {canEdit && (
            <Link href={`/dashboard/b/${businessId}/products/${id}/edit`} className={buttonVariants({ size: "sm" })}>
              <Pencil size={14} />
              Edit
            </Link>
          )}
          {canEdit && product.hasHistory && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => handleToggleActive(product.status === "ACTIVE" ? "INACTIVE" : "ACTIVE")}
            >
              <Ban size={14} />
              {product.status === "ACTIVE" ? "Deactivate" : "Reactivate"}
            </Button>
          )}
          {canDelete && !product.hasHistory && (
            <Button variant="destructive" size="sm" onClick={() => setDeleteOpen(true)}>
              <Trash2 size={14} />
              Delete
            </Button>
          )}
        </div>
      </PageHeader>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader><CardTitle className="text-xs font-medium text-muted-foreground dark:text-dark-muted">Current stock</CardTitle></CardHeader>
          <CardContent className="flex items-center gap-2 text-xl font-semibold">
            {product.currentStock} <span className="text-sm font-normal text-muted-foreground dark:text-dark-muted">{product.unit}</span>
            {isOut && <Badge variant="destructive">Out</Badge>}
            {isLow && <Badge variant="warning">Low</Badge>}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-xs font-medium text-muted-foreground dark:text-dark-muted">Selling price</CardTitle></CardHeader>
          <CardContent className="text-xl font-semibold">{formatMoney(product.sellingPrice)}</CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-xs font-medium text-muted-foreground dark:text-dark-muted">Purchase price</CardTitle></CardHeader>
          <CardContent className="text-xl font-semibold">{formatMoney(product.purchasePrice)}</CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-xs font-medium text-muted-foreground dark:text-dark-muted">Margin</CardTitle></CardHeader>
          <CardContent className="text-xl font-semibold">
            {formatMoney(margin)} <span className="text-sm font-normal text-muted-foreground dark:text-dark-muted">({marginPercent}%)</span>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-1">
          <CardHeader><CardTitle>Details</CardTitle></CardHeader>
          <CardContent>
            <dl className="flex flex-col gap-3 text-sm">
              <div className="flex justify-between gap-2">
                <dt className="text-muted-foreground dark:text-dark-muted">Brand</dt>
                <dd>{product.brand || "—"}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-muted-foreground dark:text-dark-muted">Barcode</dt>
                <dd className="font-mono">{product.barcode || "—"}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-muted-foreground dark:text-dark-muted">Unit</dt>
                <dd>{product.unit}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-muted-foreground dark:text-dark-muted">Tax rate</dt>
                <dd>{product.taxRate}%</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-muted-foreground dark:text-dark-muted">Reorder threshold</dt>
                <dd>{product.minStock}</dd>
              </div>
              {product.description && (
                <div className="flex flex-col gap-1 border-t border-border pt-3 dark:border-dark-border">
                  <dt className="text-muted-foreground dark:text-dark-muted">Description</dt>
                  <dd>{product.description}</dd>
                </div>
              )}
            </dl>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader><CardTitle>Stock history</CardTitle></CardHeader>
          <CardContent>
            {historyLoading ? (
              <p className="text-sm text-muted-foreground dark:text-dark-muted">Loading…</p>
            ) : !history?.data.length ? (
              <EmptyState icon={History} title="No stock movements yet" description="Stock-in, stock-out, and adjustments will show up here." />
            ) : (
              <div className="flex flex-col gap-3">
                {history.data.map((t) => (
                  <div key={t.id} className="flex items-center justify-between gap-3 border-b border-border pb-3 text-sm last:border-0 last:pb-0 dark:border-dark-border">
                    <div>
                      <p className="font-medium text-charcoal dark:text-dark-text">{TXN_LABEL[t.type] ?? t.type}</p>
                      <p className="text-xs text-muted-foreground dark:text-dark-muted">{t.reason} · {t.performedBy} · {timeAgo(t.createdAt)}</p>
                    </div>
                    <div className="text-right">
                      <p className={`font-semibold tabular-nums ${t.quantity >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-red-500 dark:text-red-400"}`}>
                        {t.quantity >= 0 ? "+" : ""}{t.quantity}
                      </p>
                      <p className="text-xs text-muted-foreground dark:text-dark-muted">{t.prevStock} → {t.newStock}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <StockInDialog businessId={businessId} product={product} open={dialog === "in"} onOpenChange={(o) => !o && setDialog(null)} onSuccess={() => refetch()} />
      <StockOutDialog businessId={businessId} product={product} open={dialog === "out"} onOpenChange={(o) => !o && setDialog(null)} onSuccess={() => refetch()} />
      <AdjustmentDialog businessId={businessId} product={product} open={dialog === "adjust"} onOpenChange={(o) => !o && setDialog(null)} onSuccess={() => refetch()} />

      <ConfirmDialog
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        onConfirm={handleDelete}
        title="Delete this product?"
        message={`"${product.name}" will be permanently removed. This can't be undone.`}
      />
    </div>
  );
}
