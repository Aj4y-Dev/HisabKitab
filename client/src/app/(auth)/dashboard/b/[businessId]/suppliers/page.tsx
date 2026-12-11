"use client";

import { useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { PlusCircle, Truck } from "lucide-react";
import PageHeader from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import SearchInput from "@/components/ui/search-input";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import DataTable, { type DataTableColumn, type DataTableSort } from "@/components/ui/data-table";
import SuspendedGuard from "@/components/ui/suspended-guard";
import NoViewAccess from "@/components/ui/no-view-access";
import { useToast } from "@/components/ui/toast";
import { usePermissions } from "@/features/permissions/use-permissions";
import { useSuppliersList, useCreateSupplier, useInvalidateSuppliers, type SupplierInput } from "@/features/suppliers/hooks";
import SupplierForm from "@/features/suppliers/components/supplier-form";
import { formatMoney } from "@/utils/format";
import type { Supplier } from "@/api/generated/models/supplier";

export default function SuppliersPage() {
  const { businessId } = useParams<{ businessId: string }>();
  const router = useRouter();
  const { toast } = useToast();
  const { can, effective } = usePermissions(businessId);
  const canCreate = can("suppliers", "create");
  const canView = !effective || can("suppliers", "view");

  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [hasPayable, setHasPayable] = useState(false);
  const [sort, setSort] = useState<DataTableSort | null>({ key: "outstanding", direction: "desc" });
  const [page, setPage] = useState(1);
  const pageSize = 25;
  const [createOpen, setCreateOpen] = useState(false);

  const { data, isLoading, isError, refetch } = useSuppliersList(businessId, {
    page,
    limit: pageSize,
    search: search || undefined,
    status: status === "all" ? undefined : (status as Supplier["status"]),
    hasPayable: hasPayable || undefined,
    sortField: sort?.key === "name" ? "name" : "outstanding",
    sortDir: sort?.direction ?? "desc",
  });
  const createSupplier = useCreateSupplier(businessId);
  const invalidateSuppliers = useInvalidateSuppliers(businessId);

  const totalPayables = (data?.data ?? []).reduce((s, sup) => s + sup.outstanding, 0);
  const suppliersWithDues = (data?.data ?? []).filter((s) => s.outstanding > 0).length;

  async function handleCreate(values: SupplierInput) {
    const supplier = await createSupplier.mutateAsync(values);
    invalidateSuppliers();
    toast({ title: "Supplier added", variant: "success" });
    setCreateOpen(false);
    router.push(`/dashboard/b/${businessId}/suppliers/${supplier.id}`);
  }

  const columns: DataTableColumn<Supplier>[] = [
    {
      key: "name",
      header: "Supplier",
      sortable: true,
      hideable: false,
      cell: (s) => (
        <Link href={`/dashboard/b/${businessId}/suppliers/${s.id}`} className="block hover:text-steel-blue dark:hover:text-sky-accent">
          <p className="font-medium text-charcoal dark:text-dark-text">{s.name}</p>
          <p className="text-xs text-muted-foreground">{s.company || "—"}</p>
        </Link>
      ),
    },
    {
      key: "phone",
      header: "Phone",
      cell: (s) => s.phone || "—",
    },
    {
      key: "status",
      header: "Status",
      cell: (s) => (s.status === "ACTIVE" ? "Active" : "Inactive"),
    },
    {
      key: "outstanding",
      header: "Outstanding",
      sortable: true,
      cell: (s) => (
        <span className={s.outstanding > 0 ? "font-semibold text-red-600 dark:text-red-400" : "text-muted-foreground"}>
          {formatMoney(s.outstanding)}
        </span>
      ),
    },
  ];

  if (!canView) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Suppliers" description="Everyone you buy stock from, and what you owe them." />
        <NoViewAccess resource="suppliers" />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Suppliers" description="Everyone you buy stock from, and what you owe them.">
        {canCreate && (
          <SuspendedGuard>
            <Button onClick={() => setCreateOpen(true)}>
              <PlusCircle size={16} />
              New supplier
            </Button>
          </SuspendedGuard>
        )}
      </PageHeader>

      <div className="grid gap-4 sm:grid-cols-2">
        <Card><CardContent className="flex flex-col gap-1">
          <p className="text-xs text-muted-foreground">Total payables</p>
          <p className="text-xl font-semibold text-red-600 dark:text-red-400">{formatMoney(totalPayables)}</p>
        </CardContent></Card>
        <Card><CardContent className="flex flex-col gap-1">
          <p className="text-xs text-muted-foreground">Suppliers with dues</p>
          <p className="text-xl font-semibold">{suppliersWithDues}</p>
        </CardContent></Card>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <SearchInput value={search} onChange={(v) => { setSearch(v); setPage(1); }} placeholder="Search by name, company, or phone..." />
        <Select value={status} onValueChange={(v) => { setStatus(v); setPage(1); }}>
          <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All suppliers</SelectItem>
            <SelectItem value="ACTIVE">Active</SelectItem>
            <SelectItem value="INACTIVE">Inactive</SelectItem>
          </SelectContent>
        </Select>
        <Select value={hasPayable ? "yes" : "all"} onValueChange={(v) => { setHasPayable(v === "yes"); setPage(1); }}>
          <SelectTrigger className="w-52"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All</SelectItem>
            <SelectItem value="yes">Has outstanding payable</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <DataTable
        columns={columns}
        data={data?.data ?? []}
        getRowId={(s) => s.id}
        sort={sort}
        onSortChange={setSort}
        page={page}
        pageSize={pageSize}
        total={data?.meta.total ?? 0}
        onPageChange={setPage}
        rowActions={(s) => [
          { label: "View", onClick: () => router.push(`/dashboard/b/${businessId}/suppliers/${s.id}`) },
          { label: "New purchase", onClick: () => router.push(`/dashboard/b/${businessId}/purchases/new?supplierId=${s.id}`) },
        ]}
        isLoading={isLoading}
        isError={isError}
        onRetry={() => refetch()}
        emptyIcon={Truck}
        emptyTitle="No suppliers found"
        emptyDescription={search || status !== "all" ? "Try changing your filters." : "Add your first supplier to start tracking purchases."}
        renderCard={(s) => (
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <p className="font-medium text-charcoal dark:text-dark-text">{s.name}</p>
              <span className="text-xs text-muted-foreground">{s.status === "ACTIVE" ? "Active" : "Inactive"}</span>
            </div>
            <p className="text-xs text-muted-foreground">{s.company || s.phone || "—"}</p>
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground">{s.phone || "—"}</span>
              <span className={s.outstanding > 0 ? "font-semibold text-red-600 dark:text-red-400" : "text-muted-foreground"}>
                {formatMoney(s.outstanding)}
              </span>
            </div>
          </div>
        )}
      />

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>New supplier</DialogTitle>
          </DialogHeader>
          <SupplierForm onSubmit={handleCreate} onCancel={() => setCreateOpen(false)} isSubmitting={createSupplier.isPending} />
        </DialogContent>
      </Dialog>
    </div>
  );
}
