"use client";

import { useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { Package, PlusCircle } from "lucide-react";
import PageHeader from "@/components/ui/page-header";
import { usePageTitle } from "@/lib/use-page-title";
import { Button, buttonVariants } from "@/components/ui/button";
import SearchInput from "@/components/ui/search-input";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import DataTable, { type DataTableColumn, type DataTableSort } from "@/components/ui/data-table";
import ConfirmDialog from "@/components/ui/confirm-dialog";
import SuspendedGuard from "@/components/ui/suspended-guard";
import { useToast } from "@/components/ui/toast";
import { usePermissions } from "@/features/permissions/use-permissions";
import { useProductsList, useInvalidateProducts, type ProductRow } from "@/features/products/hooks";
import { useCategoriesList } from "@/features/categories/hooks";
import { customInstance } from "@/api/axios-instance";
import { getErrorMessage } from "@/api/errors";
import { formatMoney } from "@/utils/format";

const STATUS_LABEL: Record<string, string> = {
  ACTIVE: "Active",
  INACTIVE: "Inactive",
  DISCONTINUED: "Discontinued",
};

function StockCell({ product }: { product: ProductRow }) {
  const isOut = product.currentStock === 0;
  const isLow = !isOut && product.currentStock <= product.minStock;
  return (
    <div className="flex items-center gap-2">
      <span className="tabular-nums">{product.currentStock}</span>
      {isOut && <Badge variant="destructive">Out</Badge>}
      {isLow && <Badge variant="warning">Low</Badge>}
    </div>
  );
}

export default function ProductsPage() {
  usePageTitle("Products");
  const { businessId } = useParams<{ businessId: string }>();
  const router = useRouter();
  const { toast } = useToast();
  const { can } = usePermissions(businessId);
  const invalidateProducts = useInvalidateProducts(businessId);

  const [search, setSearch] = useState("");
  const [categoryId, setCategoryId] = useState<string>("all");
  const [status, setStatus] = useState<string>("all");
  const [stockState, setStockState] = useState<string>("all");
  const [sort, setSort] = useState<DataTableSort | null>({ key: "name", direction: "asc" });
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [deleteTarget, setDeleteTarget] = useState<ProductRow | null>(null);
  const [bulkCategoryOpen, setBulkCategoryOpen] = useState(false);
  const [bulkCategoryValue, setBulkCategoryValue] = useState<string>("none");

  const { data: categoriesRes } = useCategoriesList(businessId);
  const categories = categoriesRes?.data ?? [];

  const { data, isLoading, isError, refetch } = useProductsList(businessId, {
    page,
    limit: pageSize,
    search: search || undefined,
    categoryId: categoryId === "all" ? undefined : categoryId,
    status: status === "all" ? undefined : status,
    stockState: stockState === "all" ? undefined : (stockState as "in" | "low" | "out"),
    sortField: (sort?.key as "name" | "stock" | "sellingPrice" | "updatedAt") ?? "name",
    sortDir: sort?.direction ?? "asc",
  });

  async function deleteProduct(id: string) {
    try {
      await customInstance({ url: `/businesses/${businessId}/products/${id}`, method: "DELETE" });
      invalidateProducts();
      toast({ title: "Product deleted", variant: "success" });
    } catch (err) {
      toast({ title: getErrorMessage(err, "Couldn't delete product"), variant: "error" });
    }
  }

  async function setProductStatus(id: string, newStatus: string) {
    try {
      await customInstance({ url: `/businesses/${businessId}/products/${id}`, method: "PATCH", data: { status: newStatus } });
      invalidateProducts();
      toast({ title: newStatus === "ACTIVE" ? "Product reactivated" : "Product deactivated", variant: "success" });
    } catch (err) {
      toast({ title: getErrorMessage(err, "Couldn't update product"), variant: "error" });
    }
  }

  async function bulkSetStatus(ids: Set<string>, newStatus: string) {
    try {
      await Promise.all(
        [...ids].map((id) =>
          customInstance({ url: `/businesses/${businessId}/products/${id}`, method: "PATCH", data: { status: newStatus } }),
        ),
      );
      invalidateProducts();
      setSelectedIds(new Set());
      toast({ title: `${ids.size} products updated`, variant: "success" });
    } catch {
      toast({ title: "Some products couldn't be updated", variant: "error" });
    }
  }

  async function bulkSetCategory(ids: Set<string>, targetCategoryId: string) {
    try {
      await Promise.all(
        [...ids].map((id) =>
          customInstance({
            url: `/businesses/${businessId}/products/${id}`,
            method: "PATCH",
            data: { categoryId: targetCategoryId === "none" ? null : targetCategoryId },
          }),
        ),
      );
      invalidateProducts();
      setSelectedIds(new Set());
      setBulkCategoryOpen(false);
      toast({ title: `${ids.size} products moved`, variant: "success" });
    } catch {
      toast({ title: "Some products couldn't be moved", variant: "error" });
    }
  }

  const columns: DataTableColumn<ProductRow>[] = [
    {
      key: "name",
      header: "Product",
      sortable: true,
      hideable: false,
      cell: (p) => (
        <Link href={`/dashboard/b/${businessId}/products/${p.id}`} className="block hover:text-steel-blue dark:hover:text-sky-accent">
          <p className="font-medium text-charcoal dark:text-dark-text">{p.name}</p>
          <p className="font-mono text-xs text-muted-foreground dark:text-dark-muted">{p.sku}</p>
        </Link>
      ),
    },
    {
      key: "category",
      header: "Category",
      cell: (p) => p.category?.name ?? <span className="text-muted-foreground dark:text-dark-muted">—</span>,
    },
    {
      key: "stock",
      header: "Stock",
      sortable: true,
      cell: (p) => <StockCell product={p} />,
    },
    {
      key: "sellingPrice",
      header: "Price",
      sortable: true,
      cell: (p) => formatMoney(p.sellingPrice),
    },
    {
      key: "status",
      header: "Status",
      cell: (p) => (
        <Badge variant={p.status === "ACTIVE" ? "success" : p.status === "DISCONTINUED" ? "destructive" : "outline"}>
          {STATUS_LABEL[p.status] ?? p.status}
        </Badge>
      ),
    },
  ];

  const canEdit = can("products", "edit");
  const canDelete = can("products", "delete");
  const canCreate = can("products", "create");

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Products" description="Your product catalog, prices, and stock levels.">
        {canCreate && (
          <SuspendedGuard>
            <Link href={`/dashboard/b/${businessId}/products/new`} className={buttonVariants()}>
              <PlusCircle size={16} />
              New product
            </Link>
          </SuspendedGuard>
        )}
      </PageHeader>

      <div className="flex flex-wrap items-center gap-3">
        <SearchInput value={search} onChange={(v) => { setSearch(v); setPage(1); }} placeholder="Search by name, SKU, or barcode..." />
        <Select value={categoryId} onValueChange={(v) => { setCategoryId(v); setPage(1); }}>
          <SelectTrigger className="w-44"><SelectValue placeholder="All categories" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All categories</SelectItem>
            {categories.map((c) => (
              <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={stockState} onValueChange={(v) => { setStockState(v); setPage(1); }}>
          <SelectTrigger className="w-40"><SelectValue placeholder="All stock" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All stock levels</SelectItem>
            <SelectItem value="in">In stock</SelectItem>
            <SelectItem value="low">Low stock</SelectItem>
            <SelectItem value="out">Out of stock</SelectItem>
          </SelectContent>
        </Select>
        <Select value={status} onValueChange={(v) => { setStatus(v); setPage(1); }}>
          <SelectTrigger className="w-36"><SelectValue placeholder="All status" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All status</SelectItem>
            <SelectItem value="ACTIVE">Active</SelectItem>
            <SelectItem value="INACTIVE">Inactive</SelectItem>
            <SelectItem value="DISCONTINUED">Discontinued</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <DataTable
        columns={columns}
        data={data?.data ?? []}
        getRowId={(p) => p.id}
        sort={sort}
        onSortChange={setSort}
        page={page}
        pageSize={pageSize}
        total={data?.meta.total ?? 0}
        onPageChange={setPage}
        onPageSizeChange={(s) => { setPageSize(s); setPage(1); }}
        selectable
        selectedIds={selectedIds}
        onSelectedIdsChange={setSelectedIds}
        bulkActions={
          canEdit
            ? [
                { label: "Mark active", onClick: (ids: Set<string>) => bulkSetStatus(ids, "ACTIVE") },
                { label: "Mark inactive", onClick: (ids: Set<string>) => bulkSetStatus(ids, "INACTIVE") },
                { label: "Mark discontinued", onClick: (ids: Set<string>) => bulkSetStatus(ids, "DISCONTINUED") },
                { label: "Change category", onClick: () => setBulkCategoryOpen(true) },
              ]
            : undefined
        }
        rowActions={(p) => [
          { label: "View", onClick: () => router.push(`/dashboard/b/${businessId}/products/${p.id}`) },
          ...(canEdit ? [{ label: "Edit", onClick: () => router.push(`/dashboard/b/${businessId}/products/${p.id}/edit`) }] : []),
          ...(canEdit && p.hasHistory
            ? [{
                label: p.status === "ACTIVE" ? "Deactivate" : "Reactivate",
                onClick: () => setProductStatus(p.id, p.status === "ACTIVE" ? "INACTIVE" : "ACTIVE"),
              }]
            : []),
          ...(canDelete && !p.hasHistory ? [{ label: "Delete", destructive: true, onClick: () => setDeleteTarget(p) }] : []),
        ]}
        isLoading={isLoading}
        isError={isError}
        onRetry={() => refetch()}
        emptyIcon={Package}
        emptyTitle="No products found"
        emptyDescription={search || categoryId !== "all" || status !== "all" || stockState !== "all"
          ? "Try changing your filters."
          : "Add your first product to start tracking stock and sales."}
        renderCard={(p) => (
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <p className="font-medium text-charcoal dark:text-dark-text">{p.name}</p>
              <Badge variant={p.status === "ACTIVE" ? "success" : p.status === "DISCONTINUED" ? "destructive" : "outline"}>
                {STATUS_LABEL[p.status] ?? p.status}
              </Badge>
            </div>
            <p className="font-mono text-xs text-muted-foreground dark:text-dark-muted">{p.sku} · {p.category?.name ?? "No category"}</p>
            <div className="flex items-center justify-between text-sm">
              <StockCell product={p} />
              <span className="font-semibold">{formatMoney(p.sellingPrice)}</span>
            </div>
          </div>
        )}
      />

      <ConfirmDialog
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => deleteTarget && deleteProduct(deleteTarget.id)}
        title="Delete this product?"
        message={`"${deleteTarget?.name}" will be permanently removed. This can't be undone.`}
      />
      <Dialog open={bulkCategoryOpen} onOpenChange={setBulkCategoryOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Change category for {selectedIds.size} products</DialogTitle>
          </DialogHeader>
          <Select value={bulkCategoryValue} onValueChange={setBulkCategoryValue}>
            <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="none">No category</SelectItem>
              {categories.map((c) => (
                <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <DialogFooter>
            <Button variant="outline" onClick={() => setBulkCategoryOpen(false)}>Cancel</Button>
            <Button onClick={() => bulkSetCategory(selectedIds, bulkCategoryValue)}>Apply</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
