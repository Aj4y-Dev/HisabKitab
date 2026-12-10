"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { History, PackagePlus, ShoppingCart, TriangleAlert } from "lucide-react";
import PageHeader from "@/components/ui/page-header";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "cn";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import DataTable, { type DataTableColumn } from "@/components/ui/data-table";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { useToast } from "@/components/ui/toast";
import { usePermissions } from "@/features/permissions/use-permissions";
import { useProductsList } from "@/features/products/hooks";
import { StockInDialog } from "@/features/stock/components/stock-dialogs";
import type { Product } from "@/api/generated/models/product";

function suggestedReorderQty(product: Product): number {
  return Math.max(product.minStock * 2 - product.currentStock, product.minStock, 1);
}

function ProductTable({
  businessId,
  products,
  isLoading,
  isError,
  onRetry,
  selectedIds,
  onSelectedIdsChange,
  canRecordStock,
  onStockIn,
  emptyTitle,
  emptyDescription,
}: {
  businessId: string;
  products: Product[];
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
  selectedIds: Set<string>;
  onSelectedIdsChange: (ids: Set<string>) => void;
  canRecordStock: boolean;
  onStockIn: (p: Product) => void;
  emptyTitle: string;
  emptyDescription: string;
}) {
  const columns: DataTableColumn<Product>[] = [
    {
      key: "name",
      header: "Product",
      hideable: false,
      cell: (p) => (
        <Link href={`/dashboard/b/${businessId}/products/${p.id}`} className="hover:text-steel-blue dark:hover:text-sky-accent">
          <p className="font-medium text-charcoal dark:text-dark-text">{p.name}</p>
          <p className="font-mono text-xs text-muted-foreground dark:text-dark-muted">{p.sku}</p>
        </Link>
      ),
    },
    { key: "currentStock", header: "Current stock", cell: (p) => p.currentStock },
    { key: "minStock", header: "Reorder threshold", cell: (p) => p.minStock },
    { key: "suggested", header: "Suggested reorder", cell: (p) => <Badge variant="warning">{suggestedReorderQty(p)}</Badge> },
    {
      key: "actions",
      header: "",
      cell: (p) =>
        canRecordStock && (
          <Button size="sm" variant="outline" onClick={() => onStockIn(p)}>
            <PackagePlus size={13} />
            Stock in
          </Button>
        ),
    },
  ];

  return (
    <DataTable
      columns={columns}
      data={products}
      getRowId={(p) => p.id}
      page={1}
      pageSize={100}
      total={products.length}
      onPageChange={() => {}}
      selectable
      selectedIds={selectedIds}
      onSelectedIdsChange={onSelectedIdsChange}
      isLoading={isLoading}
      isError={isError}
      onRetry={onRetry}
      emptyIcon={TriangleAlert}
      emptyTitle={emptyTitle}
      emptyDescription={emptyDescription}
    />
  );
}

export default function LowStockPage() {
  const { businessId } = useParams<{ businessId: string }>();
  const { toast } = useToast();
  const { can } = usePermissions(businessId);
  const canRecordStock = can("stock", "create");

  const [tab, setTab] = useState<"low" | "out">("low");
  const [lowSelected, setLowSelected] = useState<Set<string>>(new Set());
  const [outSelected, setOutSelected] = useState<Set<string>>(new Set());
  const [stockInTarget, setStockInTarget] = useState<Product | null>(null);
  const [createPurchaseOpen, setCreatePurchaseOpen] = useState(false);

  const low = useProductsList(businessId, { stockState: "low", limit: 100, sortField: "stock", sortDir: "asc" });
  const out = useProductsList(businessId, { stockState: "out", limit: 100, sortField: "name", sortDir: "asc" });

  const selected = tab === "low" ? lowSelected : outSelected;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Low & out of stock" description="Products that need restocking soon." />

      <div className="flex w-fit gap-1 rounded-lg border border-border p-1 dark:border-dark-border">
        <Link href={`/dashboard/b/${businessId}/stock`} className={buttonVariants({ size: "sm", variant: "ghost" })}>
          <History size={14} />
          All movements
        </Link>
        <span className={cn(buttonVariants({ size: "sm", variant: "secondary" }), "pointer-events-none")}>
          <TriangleAlert size={14} />
          Low &amp; out of stock
        </span>
      </div>

      <Tabs value={tab} onValueChange={(v) => setTab(v as "low" | "out")}>
        <div className="flex items-center justify-between gap-3">
          <TabsList>
            <TabsTrigger value="low">Low stock ({low.data?.meta.total ?? 0})</TabsTrigger>
            <TabsTrigger value="out">Out of stock ({out.data?.meta.total ?? 0})</TabsTrigger>
          </TabsList>
          {selected.size > 0 && (
            <Button variant="outline" size="sm" onClick={() => setCreatePurchaseOpen(true)}>
              <ShoppingCart size={14} />
              Create purchase ({selected.size})
            </Button>
          )}
        </div>

        <TabsContent value="low" className="mt-4">
          <ProductTable
            businessId={businessId}
            products={low.data?.data ?? []}
            isLoading={low.isLoading}
            isError={low.isError}
            onRetry={() => low.refetch()}
            selectedIds={lowSelected}
            onSelectedIdsChange={setLowSelected}
            canRecordStock={canRecordStock}
            onStockIn={setStockInTarget}
            emptyTitle="Nothing low on stock"
            emptyDescription="Every product is above its reorder threshold."
          />
        </TabsContent>
        <TabsContent value="out" className="mt-4">
          <ProductTable
            businessId={businessId}
            products={out.data?.data ?? []}
            isLoading={out.isLoading}
            isError={out.isError}
            onRetry={() => out.refetch()}
            selectedIds={outSelected}
            onSelectedIdsChange={setOutSelected}
            canRecordStock={canRecordStock}
            onStockIn={setStockInTarget}
            emptyTitle="Nothing out of stock"
            emptyDescription="All your products have stock on hand."
          />
        </TabsContent>
      </Tabs>

      {stockInTarget && (
        <StockInDialog
          businessId={businessId}
          product={stockInTarget}
          open={!!stockInTarget}
          onOpenChange={(o) => !o && setStockInTarget(null)}
          onSuccess={() => {
            low.refetch();
            out.refetch();
          }}
        />
      )}

      <Dialog open={createPurchaseOpen} onOpenChange={setCreatePurchaseOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create purchase order</DialogTitle>
            <DialogDescription>
              Bulk purchase-order creation from selected products isn&apos;t wired up yet — see docs/backend-gaps.md.
              For now, record stock manually from each product&apos;s page once goods arrive, or go to Purchases to create one by hand.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setCreatePurchaseOpen(false);
                toast({ title: "Noted — this is a placeholder for now", variant: "info" });
              }}
            >
              Got it
            </Button>
            <Link href={`/dashboard/b/${businessId}/purchases`} className="inline-flex">
              <Button onClick={() => setCreatePurchaseOpen(false)}>Go to Purchases</Button>
            </Link>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
