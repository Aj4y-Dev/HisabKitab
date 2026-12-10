"use client";

import { useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { PlusCircle, Users } from "lucide-react";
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
import { useToast } from "@/components/ui/toast";
import { usePermissions } from "@/features/permissions/use-permissions";
import { useCustomersList, useCreateCustomer, useInvalidateCustomers, type CustomerRow, type CustomerInput } from "@/features/customers/hooks";
import CustomerForm from "@/features/customers/components/customer-form";
import { formatMoney, daysUntil } from "@/utils/format";

function timeAgoLabel(iso: string | null): string {
  if (!iso) return "No activity";
  const days = -daysUntil(iso);
  if (days < 1) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 30) return `${days}d ago`;
  return `${Math.floor(days / 30)}mo ago`;
}

export default function CustomersPage() {
  const { businessId } = useParams<{ businessId: string }>();
  const router = useRouter();
  const { toast } = useToast();
  const { can } = usePermissions(businessId);
  const canCreate = can("customers", "create");

  const { data: customers, isLoading, isError, refetch } = useCustomersList(businessId);
  const createCustomer = useCreateCustomer(businessId);
  const invalidateCustomers = useInvalidateCustomers(businessId);

  const [search, setSearch] = useState("");
  const [dueFilter, setDueFilter] = useState<"all" | "has-dues" | "no-activity">("all");
  const [sort, setSort] = useState<DataTableSort | null>({ key: "outstanding", direction: "desc" });
  const [page, setPage] = useState(1);
  const pageSize = 25;
  const [createOpen, setCreateOpen] = useState(false);

  const filtered = useMemo(() => {
    let items = customers ?? [];
    const q = search.toLowerCase().trim();
    if (q) items = items.filter((c) => c.name.toLowerCase().includes(q) || c.phone.includes(q));
    if (dueFilter === "has-dues") items = items.filter((c) => c.outstanding > 0);
    if (dueFilter === "no-activity") {
      items = items.filter((c) => !c.lastActivityAt || -daysUntil(c.lastActivityAt) >= 30);
    }
    const sorted = [...items];
    const key = sort?.key ?? "outstanding";
    const dir = sort?.direction === "asc" ? 1 : -1;
    sorted.sort((a, b) => {
      if (key === "name") return dir * a.name.localeCompare(b.name);
      if (key === "lastActivityAt") return dir * (a.lastActivityAt ?? "").localeCompare(b.lastActivityAt ?? "");
      return dir * (a.outstanding - b.outstanding);
    });
    return sorted;
  }, [customers, search, dueFilter, sort]);

  const pageItems = filtered.slice((page - 1) * pageSize, page * pageSize);
  const totalReceivables = (customers ?? []).reduce((s, c) => s + c.outstanding, 0);
  const customersWithDues = (customers ?? []).filter((c) => c.outstanding > 0).length;

  async function handleCreate(values: CustomerInput) {
    const customer = await createCustomer.mutateAsync(values);
    invalidateCustomers();
    toast({ title: "Customer added", variant: "success" });
    setCreateOpen(false);
    router.push(`/dashboard/b/${businessId}/customers/${customer.id}`);
  }

  const columns: DataTableColumn<CustomerRow>[] = [
    {
      key: "name",
      header: "Customer",
      sortable: true,
      hideable: false,
      cell: (c) => (
        <Link href={`/dashboard/b/${businessId}/customers/${c.id}`} className="block hover:text-steel-blue dark:hover:text-sky-accent">
          <p className="font-medium text-charcoal dark:text-dark-text">{c.name}</p>
          <p className="text-xs text-muted-foreground dark:text-dark-muted">{c.phone || "—"}</p>
        </Link>
      ),
    },
    {
      key: "totalPurchases",
      header: "Total purchases",
      cell: (c) => formatMoney(c.totalPurchases),
    },
    {
      key: "outstanding",
      header: "Outstanding",
      sortable: true,
      cell: (c) => (
        <span className={c.outstanding > 0 ? "font-semibold text-red-600 dark:text-red-400" : "text-muted-foreground dark:text-dark-muted"}>
          {formatMoney(c.outstanding)}
        </span>
      ),
    },
    {
      key: "lastActivityAt",
      header: "Last activity",
      sortable: true,
      cell: (c) => timeAgoLabel(c.lastActivityAt),
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Customers" description="Everyone with a khata account or purchase history.">
        {canCreate && (
          <SuspendedGuard>
            <Button onClick={() => setCreateOpen(true)}>
              <PlusCircle size={16} />
              New customer
            </Button>
          </SuspendedGuard>
        )}
      </PageHeader>

      <div className="grid gap-4 sm:grid-cols-2">
        <Card><CardContent className="flex flex-col gap-1">
          <p className="text-xs text-muted-foreground dark:text-dark-muted">Total receivables</p>
          <p className="text-xl font-semibold text-red-600 dark:text-red-400">{formatMoney(totalReceivables)}</p>
        </CardContent></Card>
        <Card><CardContent className="flex flex-col gap-1">
          <p className="text-xs text-muted-foreground dark:text-dark-muted">Customers with dues</p>
          <p className="text-xl font-semibold">{customersWithDues}</p>
        </CardContent></Card>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <SearchInput value={search} onChange={(v) => { setSearch(v); setPage(1); }} placeholder="Search by name or phone..." />
        <Select value={dueFilter} onValueChange={(v) => { setDueFilter(v as typeof dueFilter); setPage(1); }}>
          <SelectTrigger className="w-52"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All customers</SelectItem>
            <SelectItem value="has-dues">Has outstanding balance</SelectItem>
            <SelectItem value="no-activity">No activity in 30+ days</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <DataTable
        columns={columns}
        data={pageItems}
        getRowId={(c) => c.id}
        sort={sort}
        onSortChange={setSort}
        page={page}
        pageSize={pageSize}
        total={filtered.length}
        onPageChange={setPage}
        rowActions={(c) => [
          { label: "View", onClick: () => router.push(`/dashboard/b/${businessId}/customers/${c.id}`) },
          { label: "Record payment", onClick: () => router.push(`/dashboard/b/${businessId}/customers/${c.id}?action=payment`) },
          { label: "New sale", onClick: () => router.push(`/dashboard/b/${businessId}/invoices/new?customerId=${c.id}`) },
          ...(canCreate ? [{ label: "Edit", onClick: () => router.push(`/dashboard/b/${businessId}/customers/${c.id}?action=edit`) }] : []),
        ]}
        isLoading={isLoading}
        isError={isError}
        onRetry={() => refetch()}
        emptyIcon={Users}
        emptyTitle="No customers found"
        emptyDescription={search || dueFilter !== "all" ? "Try changing your filters." : "Add your first customer to start tracking khata."}
        renderCard={(c) => (
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <p className="font-medium text-charcoal dark:text-dark-text">{c.name}</p>
              <span className="text-xs text-muted-foreground dark:text-dark-muted">{timeAgoLabel(c.lastActivityAt)}</span>
            </div>
            <p className="text-xs text-muted-foreground dark:text-dark-muted">{c.phone || "—"}</p>
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground dark:text-dark-muted">{formatMoney(c.totalPurchases)}</span>
              <span className={c.outstanding > 0 ? "font-semibold text-red-600 dark:text-red-400" : "text-muted-foreground dark:text-dark-muted"}>
                {formatMoney(c.outstanding)}
              </span>
            </div>
          </div>
        )}
      />

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>New customer</DialogTitle>
          </DialogHeader>
          <CustomerForm
            onSubmit={handleCreate}
            onCancel={() => setCreateOpen(false)}
            isSubmitting={createCustomer.isPending}
            guardNavigation={false}
          />
        </DialogContent>
      </Dialog>
    </div>
  );
}
