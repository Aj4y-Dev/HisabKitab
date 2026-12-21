"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Users, Download } from "lucide-react";
import PageHeader from "@/components/ui/page-header";
import { usePageTitle } from "@/lib/use-page-title";
import { Button } from "@/components/ui/button";
import SearchInput from "@/components/ui/search-input";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import DataTable, { type DataTableColumn, type DataTableSort } from "@/components/ui/data-table";
import StatusBadge from "@/components/ui/status-badge";
import type { StatusBadgeVariant } from "@/components/ui/status-badge";
import NoViewAccess from "@/components/ui/no-view-access";
import Timestamp from "@/components/admin/timestamp";
import { useAdminPermissions } from "@/features/admin-permissions/use-admin-permissions";
import { useAdminAccountsList } from "@/features/admin-accounts/hooks";
import type { AdminAccountRow, AccountStatus } from "@/api/admin-types";
import { buildCsv, downloadCsv } from "@/utils/csv";

const STATUS_META: Record<AccountStatus, { label: string; variant: StatusBadgeVariant }> = {
  active: { label: "Active", variant: "success" },
  suspended: { label: "Suspended", variant: "warning" },
  deleted: { label: "Deleted", variant: "danger" },
};

const PLAN_OPTIONS = ["Free", "Basic", "Pro", "Enterprise"];
const PAGE_SIZE = 25;

export default function AdminAccountsPage() {
  usePageTitle("Accounts");
  const router = useRouter();
  const { can } = useAdminPermissions();
  const canView = can("accounts", "list");

  const [q, setQ] = useState("");
  const [status, setStatus] = useState<string>("all");
  const [planName, setPlanName] = useState<string>("all");
  const [sort, setSort] = useState<DataTableSort | null>({ key: "createdAt", direction: "desc" });
  const [page, setPage] = useState(1);

  const { data, isLoading, isError, refetch } = useAdminAccountsList({
    page,
    limit: PAGE_SIZE,
    q: q || undefined,
    status: status === "all" ? undefined : status,
    planName: planName === "all" ? undefined : planName,
    sort: sort?.key,
    sortDir: sort?.direction,
  });

  if (!canView) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Accounts" description="Every HisabKitab account on the platform." />
        <NoViewAccess resource="accounts" />
      </div>
    );
  }

  function handleExport() {
    if (!data?.data.length) return;
    const csv = buildCsv(data.data, [
      { header: "ID", value: (r) => r.id },
      { header: "Email", value: (r) => r.email },
      { header: "Phone", value: (r) => r.phone ?? "" },
      { header: "Full name", value: (r) => r.fullName },
      { header: "Status", value: (r) => r.status },
      { header: "Plan", value: (r) => r.planName },
      { header: "Created at", value: (r) => r.createdAt },
      { header: "Last login at", value: (r) => r.lastLoginAt ?? "" },
    ]);
    downloadCsv(`accounts-page-${page}.csv`, csv);
  }

  const columns: DataTableColumn<AdminAccountRow>[] = [
    {
      key: "fullName",
      header: "Account",
      sortable: true,
      hideable: false,
      cell: (a) => (
        <button onClick={() => router.push(`/admin/accounts/${a.id}`)} className="block text-left hover:text-steel-blue dark:hover:text-sky-accent">
          <p className="font-medium text-charcoal dark:text-dark-text">{a.fullName}</p>
          <p className="text-xs text-muted-foreground dark:text-dark-muted">{a.email}</p>
        </button>
      ),
    },
    { key: "planName", header: "Plan", sortable: true, cell: (a) => a.planName },
    {
      key: "status",
      header: "Status",
      sortable: true,
      cell: (a) => <StatusBadge label={STATUS_META[a.status].label} variant={STATUS_META[a.status].variant} />,
    },
    { key: "createdAt", header: "Created", sortable: true, cell: (a) => <Timestamp iso={a.createdAt} /> },
    { key: "lastLoginAt", header: "Last login", sortable: true, cell: (a) => <Timestamp iso={a.lastLoginAt} /> },
  ];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Accounts" description="Every HisabKitab account on the platform.">
        <Button variant="outline" onClick={handleExport} disabled={!data?.data.length}>
          <Download size={14} />
          Export CSV
        </Button>
      </PageHeader>

      <div className="flex flex-wrap items-center gap-3">
        <SearchInput value={q} onChange={(v) => { setQ(v); setPage(1); }} placeholder="Search by name, email, or phone..." />
        <Select value={status} onValueChange={(v) => { setStatus(v); setPage(1); }}>
          <SelectTrigger aria-label="Filter by status" className="w-40"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            <SelectItem value="active">Active</SelectItem>
            <SelectItem value="suspended">Suspended</SelectItem>
            <SelectItem value="deleted">Deleted</SelectItem>
          </SelectContent>
        </Select>
        <Select value={planName} onValueChange={(v) => { setPlanName(v); setPage(1); }}>
          <SelectTrigger aria-label="Filter by plan" className="w-40"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All plans</SelectItem>
            {PLAN_OPTIONS.map((p) => (
              <SelectItem key={p} value={p}>{p}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <DataTable
        columns={columns}
        data={data?.data ?? []}
        getRowId={(a) => a.id}
        sort={sort}
        onSortChange={setSort}
        page={page}
        pageSize={PAGE_SIZE}
        total={data?.meta.total ?? 0}
        onPageChange={setPage}
        rowActions={() => [{ label: "View", onClick: (row) => router.push(`/admin/accounts/${row.id}`) }]}
        isLoading={isLoading}
        isError={isError}
        onRetry={() => refetch()}
        emptyIcon={Users}
        emptyTitle="No accounts found"
        emptyDescription={q || status !== "all" || planName !== "all" ? "Try changing your filters." : undefined}
        renderCard={(a) => (
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <p className="font-medium text-charcoal dark:text-dark-text">{a.fullName}</p>
              <StatusBadge label={STATUS_META[a.status].label} variant={STATUS_META[a.status].variant} />
            </div>
            <p className="text-xs text-muted-foreground dark:text-dark-muted">{a.email}</p>
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground dark:text-dark-muted">{a.planName}</span>
              <Timestamp iso={a.createdAt} className="text-xs text-muted-foreground dark:text-dark-muted" />
            </div>
          </div>
        )}
      />
    </div>
  );
}
