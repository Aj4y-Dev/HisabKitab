"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CreditCard, Download } from "lucide-react";
import PageHeader from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import DataTable, { type DataTableColumn } from "@/components/ui/data-table";
import StatusBadge from "@/components/ui/status-badge";
import NoViewAccess from "@/components/ui/no-view-access";
import Timestamp from "@/components/admin/timestamp";
import { useAdminPermissions } from "@/features/admin-permissions/use-admin-permissions";
import { useAdminSubscriptionsList } from "@/features/admin-subscriptions/hooks";
import type { AdminSubscriptionRow, SubscriptionStatus } from "@/api/admin-types";
import { buildCsv, downloadCsv } from "@/utils/csv";

const STATUS_META: Record<SubscriptionStatus, { label: string; className: string }> = {
  trial: { label: "Trial", className: "bg-pale-blue-grey dark:bg-dark-surface-2 text-steel-blue dark:text-sky-accent" },
  active: { label: "Active", className: "bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400" },
  expired: { label: "Expired", className: "bg-marigold-light dark:bg-marigold/20 text-marigold-dark dark:text-marigold" },
  cancelled: { label: "Cancelled", className: "bg-red-50 dark:bg-red-500/15 text-red-600 dark:text-red-400" },
};

const PLAN_OPTIONS = ["Free", "Basic", "Pro", "Enterprise"];
const EXPIRING_OPTIONS = [
  { value: "all", label: "Any expiry" },
  { value: "7", label: "Expiring in 7 days" },
  { value: "30", label: "Expiring in 30 days" },
];
const PAGE_SIZE = 25;

export default function AdminSubscriptionsPage() {
  const router = useRouter();
  const { can } = useAdminPermissions();
  const canView = can("subscriptions", "list");

  const [planName, setPlanName] = useState("all");
  const [status, setStatus] = useState("all");
  const [expiringWithinDays, setExpiringWithinDays] = useState("all");
  const [page, setPage] = useState(1);

  const { data, isLoading, isError, refetch } = useAdminSubscriptionsList({
    page,
    limit: PAGE_SIZE,
    planName: planName === "all" ? undefined : planName,
    status: status === "all" ? undefined : status,
    expiringWithinDays: expiringWithinDays === "all" ? undefined : Number(expiringWithinDays),
  });

  if (!canView) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Subscriptions" description="Every account's subscription state." />
        <NoViewAccess resource="subscriptions" />
      </div>
    );
  }

  function handleExport() {
    if (!data?.data.length) return;
    const csv = buildCsv(data.data, [
      { header: "Account", value: (r) => r.accountEmail },
      { header: "Plan", value: (r) => r.planName },
      { header: "Cycle", value: (r) => r.billingCycle },
      { header: "Status", value: (r) => r.status },
      { header: "Started", value: (r) => r.startsAt },
      { header: "Expires", value: (r) => r.expiresAt },
      { header: "Pending downgrade", value: (r) => r.pendingDowngrade?.planName ?? "" },
    ]);
    downloadCsv(`subscriptions-page-${page}.csv`, csv);
  }

  const columns: DataTableColumn<AdminSubscriptionRow>[] = [
    {
      key: "accountEmail",
      header: "Account",
      hideable: false,
      cell: (s) => (
        <button onClick={() => router.push(`/admin/subscriptions/${s.id}`)} className="block text-left hover:text-steel-blue dark:hover:text-sky-accent">
          <p className="font-medium text-charcoal dark:text-dark-text">{s.accountEmail}</p>
        </button>
      ),
    },
    { key: "planName", header: "Plan", cell: (s) => s.planName },
    { key: "billingCycle", header: "Cycle", cell: (s) => <span className="capitalize">{s.billingCycle}</span> },
    { key: "status", header: "Status", cell: (s) => <StatusBadge label={STATUS_META[s.status].label} className={STATUS_META[s.status].className} /> },
    { key: "startsAt", header: "Started", cell: (s) => <Timestamp iso={s.startsAt} /> },
    { key: "expiresAt", header: "Expires", cell: (s) => <Timestamp iso={s.expiresAt} /> },
    {
      key: "pendingDowngrade",
      header: "Pending downgrade",
      cell: (s) =>
        s.pendingDowngrade ? (
          <span className="text-marigold-dark dark:text-marigold">
            → {s.pendingDowngrade.planName} on <Timestamp iso={s.pendingDowngrade.effectiveAt} />
          </span>
        ) : (
          <span className="text-muted-foreground dark:text-dark-muted">—</span>
        ),
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Subscriptions" description="Every account's subscription state.">
        <Button variant="outline" onClick={handleExport} disabled={!data?.data.length}>
          <Download size={14} />
          Export CSV
        </Button>
      </PageHeader>

      <div className="flex flex-wrap items-center gap-3">
        <Select value={planName} onValueChange={(v) => { setPlanName(v); setPage(1); }}>
          <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All plans</SelectItem>
            {PLAN_OPTIONS.map((p) => (
              <SelectItem key={p} value={p}>{p}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={status} onValueChange={(v) => { setStatus(v); setPage(1); }}>
          <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            <SelectItem value="trial">Trial</SelectItem>
            <SelectItem value="active">Active</SelectItem>
            <SelectItem value="expired">Expired</SelectItem>
            <SelectItem value="cancelled">Cancelled</SelectItem>
          </SelectContent>
        </Select>
        <Select value={expiringWithinDays} onValueChange={(v) => { setExpiringWithinDays(v); setPage(1); }}>
          <SelectTrigger className="w-48"><SelectValue /></SelectTrigger>
          <SelectContent>
            {EXPIRING_OPTIONS.map((o) => (
              <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <DataTable
        columns={columns}
        data={data?.data ?? []}
        getRowId={(s) => s.id}
        page={page}
        pageSize={PAGE_SIZE}
        total={data?.meta.total ?? 0}
        onPageChange={setPage}
        isLoading={isLoading}
        isError={isError}
        onRetry={() => refetch()}
        emptyIcon={CreditCard}
        emptyTitle="No subscriptions found"
      />
    </div>
  );
}
