"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Receipt, Download } from "lucide-react";
import PageHeader from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import SearchInput from "@/components/ui/search-input";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import DateRangePicker from "@/components/ui/date-range-picker";
import type { DateRange } from "@/components/ui/calendar";
import DataTable, { type DataTableColumn } from "@/components/ui/data-table";
import StatusBadge from "@/components/ui/status-badge";
import NoViewAccess from "@/components/ui/no-view-access";
import Timestamp from "@/components/admin/timestamp";
import { useAdminPermissions } from "@/features/admin-permissions/use-admin-permissions";
import { useAdminPaymentsList } from "@/features/admin-payments/hooks";
import type { AdminPaymentRow, AdminPaymentStatus } from "@/api/admin-types";
import { formatMoney } from "@/utils/format";
import { buildCsv, downloadCsv } from "@/utils/csv";

const STATUS_META: Record<AdminPaymentStatus, { label: string; className: string }> = {
  completed: { label: "Completed", className: "bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400" },
  pending: { label: "Pending", className: "bg-pale-blue-grey dark:bg-dark-surface-2 text-steel-blue dark:text-sky-accent" },
  failed: { label: "Failed", className: "bg-red-50 dark:bg-red-500/15 text-red-600 dark:text-red-400" },
  expired: { label: "Expired", className: "bg-marigold-light dark:bg-marigold/20 text-marigold-dark dark:text-marigold" },
  refunded: { label: "Refunded", className: "bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400" },
};
const PAGE_SIZE = 25;

export default function AdminPaymentsPage() {
  const router = useRouter();
  const { can } = useAdminPermissions();
  const canView = can("payments", "list");

  const [q, setQ] = useState("");
  const [gateway, setGateway] = useState("all");
  const [status, setStatus] = useState("all");
  const [range, setRange] = useState<DateRange>({ from: null, to: null });
  const [minAmount, setMinAmount] = useState("");
  const [maxAmount, setMaxAmount] = useState("");
  const [page, setPage] = useState(1);

  const { data, isLoading, isError, refetch } = useAdminPaymentsList({
    page,
    limit: PAGE_SIZE,
    q: q || undefined,
    gateway: gateway === "all" ? undefined : gateway,
    status: status === "all" ? undefined : status,
    from: range.from?.toISOString(),
    to: range.to?.toISOString(),
    minAmount: minAmount ? Number(minAmount) : undefined,
    maxAmount: maxAmount ? Number(maxAmount) : undefined,
  });

  if (!canView) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Payments" description="Every payment across every account." />
        <NoViewAccess resource="payments" />
      </div>
    );
  }

  function handleExport() {
    if (!data?.data.length) return;
    const csv = buildCsv(data.data, [
      { header: "Date", value: (r) => r.createdAt },
      { header: "Account", value: (r) => r.accountEmail },
      { header: "Plan", value: (r) => r.planName },
      { header: "Gateway", value: (r) => r.gateway },
      { header: "Amount", value: (r) => r.amount },
      { header: "Status", value: (r) => r.status },
      { header: "Order ID", value: (r) => r.orderId },
      { header: "Gateway txn ID", value: (r) => r.gatewayTxnId ?? "" },
    ]);
    downloadCsv(`payments-page-${page}.csv`, csv);
  }

  const columns: DataTableColumn<AdminPaymentRow>[] = [
    { key: "createdAt", header: "Date", cell: (p) => <Timestamp iso={p.createdAt} /> },
    {
      key: "accountEmail",
      header: "Account",
      hideable: false,
      cell: (p) => (
        <button onClick={() => router.push(`/admin/payments/${p.id}`)} className="block text-left hover:text-steel-blue dark:hover:text-sky-accent">
          <p className="font-medium text-charcoal dark:text-dark-text">{p.accountEmail}</p>
        </button>
      ),
    },
    { key: "planName", header: "Plan", cell: (p) => p.planName },
    { key: "gateway", header: "Gateway", cell: (p) => p.gateway },
    { key: "amount", header: "Amount", cell: (p) => formatMoney(p.amount) },
    { key: "status", header: "Status", cell: (p) => <StatusBadge label={STATUS_META[p.status].label} className={STATUS_META[p.status].className} /> },
    { key: "orderId", header: "Order ID", cell: (p) => p.orderId },
    { key: "gatewayTxnId", header: "Gateway txn ID", cell: (p) => p.gatewayTxnId ?? "—" },
  ];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Payments" description="Every payment across every account.">
        <Button variant="outline" onClick={handleExport} disabled={!data?.data.length}>
          <Download size={14} />
          Export CSV
        </Button>
      </PageHeader>

      {data?.summary && (
        <div className="grid gap-4 sm:grid-cols-3">
          <Card><CardContent className="flex flex-col gap-1"><p className="text-xs text-muted-foreground dark:text-dark-muted">Completed (filtered)</p><p className="text-xl font-semibold text-emerald-600 dark:text-emerald-400">{formatMoney(data.summary.completedTotal)}</p></CardContent></Card>
          <Card><CardContent className="flex flex-col gap-1"><p className="text-xs text-muted-foreground dark:text-dark-muted">Refunded (filtered)</p><p className="text-xl font-semibold text-indigo-600 dark:text-indigo-400">{formatMoney(data.summary.refundedTotal)}</p></CardContent></Card>
          <Card><CardContent className="flex flex-col gap-1"><p className="text-xs text-muted-foreground dark:text-dark-muted">Pending (filtered)</p><p className="text-xl font-semibold">{data.summary.pendingCount}</p></CardContent></Card>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <SearchInput value={q} onChange={(v) => { setQ(v); setPage(1); }} placeholder="Search order ID or txn ID..." />
        <Select value={gateway} onValueChange={(v) => { setGateway(v); setPage(1); }}>
          <SelectTrigger className="w-36"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All gateways</SelectItem>
            <SelectItem value="ESEWA">eSewa</SelectItem>
            <SelectItem value="KHALTI">Khalti</SelectItem>
          </SelectContent>
        </Select>
        <Select value={status} onValueChange={(v) => { setStatus(v); setPage(1); }}>
          <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            <SelectItem value="completed">Completed</SelectItem>
            <SelectItem value="pending">Pending</SelectItem>
            <SelectItem value="failed">Failed</SelectItem>
            <SelectItem value="expired">Expired</SelectItem>
            <SelectItem value="refunded">Refunded</SelectItem>
          </SelectContent>
        </Select>
        <DateRangePicker value={range} onChange={(r) => { setRange(r); setPage(1); }} />
        <Input type="number" placeholder="Min amount" className="w-28" value={minAmount} onChange={(e) => { setMinAmount(e.target.value); setPage(1); }} />
        <Input type="number" placeholder="Max amount" className="w-28" value={maxAmount} onChange={(e) => { setMaxAmount(e.target.value); setPage(1); }} />
      </div>

      <DataTable
        columns={columns}
        data={data?.data ?? []}
        getRowId={(p) => p.id}
        page={page}
        pageSize={PAGE_SIZE}
        total={data?.meta.total ?? 0}
        onPageChange={setPage}
        isLoading={isLoading}
        isError={isError}
        onRetry={() => refetch()}
        emptyIcon={Receipt}
        emptyTitle="No payments found"
      />
    </div>
  );
}
