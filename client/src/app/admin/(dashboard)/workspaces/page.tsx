"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Building2, Users, Download } from "lucide-react";
import PageHeader from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import SearchInput from "@/components/ui/search-input";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import DataTable, { type DataTableColumn } from "@/components/ui/data-table";
import StatusBadge from "@/components/ui/status-badge";
import NoViewAccess from "@/components/ui/no-view-access";
import Timestamp from "@/components/admin/timestamp";
import { useAdminPermissions } from "@/features/admin-permissions/use-admin-permissions";
import { useAdminBusinessesList, useAdminFamiliesList } from "@/features/admin-workspaces/hooks";
import type { AdminBusinessRow, AdminFamilyRow, WorkspaceStatus } from "@/api/admin-types";
import { buildCsv, downloadCsv } from "@/utils/csv";

const STATUS_META: Record<WorkspaceStatus, { label: string; className: string }> = {
  ACTIVE: { label: "Active", className: "bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400" },
  SUSPENDED: { label: "Suspended", className: "bg-marigold-light dark:bg-marigold/20 text-marigold-dark dark:text-marigold" },
};

const PLAN_OPTIONS = ["Free", "Basic", "Pro", "Enterprise"];
const PAGE_SIZE = 25;

function StatusCell({ status }: { status: WorkspaceStatus }) {
  return <StatusBadge label={STATUS_META[status].label} className={STATUS_META[status].className} />;
}

export default function AdminWorkspacesPage() {
  const router = useRouter();
  const { can } = useAdminPermissions();
  const canView = can("workspaces", "list");

  const [tab, setTab] = useState<"businesses" | "families">("businesses");
  const [owner, setOwner] = useState("");
  const [status, setStatus] = useState("all");
  const [planName, setPlanName] = useState("all");
  const [page, setPage] = useState(1);

  const businessesQuery = useAdminBusinessesList({
    page,
    limit: PAGE_SIZE,
    owner: owner || undefined,
    status: status === "all" ? undefined : status,
    planName: planName === "all" ? undefined : planName,
  });
  const familiesQuery = useAdminFamiliesList({
    page,
    limit: PAGE_SIZE,
    owner: owner || undefined,
    status: status === "all" ? undefined : status,
    planName: planName === "all" ? undefined : planName,
  });

  if (!canView) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Workspaces" description="Every business and family workspace on the platform." />
        <NoViewAccess resource="workspaces" />
      </div>
    );
  }

  const activeQuery = tab === "businesses" ? businessesQuery : familiesQuery;

  function handleExport() {
    if (tab === "businesses" && businessesQuery.data?.data.length) {
      const csv = buildCsv(businessesQuery.data.data, [
        { header: "ID", value: (r) => r.id },
        { header: "Name", value: (r) => r.name },
        { header: "Owner", value: (r) => r.ownerEmail },
        { header: "Plan", value: (r) => r.planName },
        { header: "Status", value: (r) => r.status },
        { header: "Staff", value: (r) => r.staffCount },
        { header: "Products", value: (r) => r.productCount },
        { header: "Created at", value: (r) => r.createdAt },
      ]);
      downloadCsv(`businesses-page-${page}.csv`, csv);
    } else if (familiesQuery.data?.data.length) {
      const csv = buildCsv(familiesQuery.data.data, [
        { header: "ID", value: (r) => r.id },
        { header: "Name", value: (r) => r.name },
        { header: "Owner", value: (r) => r.ownerEmail },
        { header: "Plan", value: (r) => r.planName },
        { header: "Status", value: (r) => r.status },
        { header: "Members", value: (r) => r.memberCount },
        { header: "Created at", value: (r) => r.createdAt },
      ]);
      downloadCsv(`families-page-${page}.csv`, csv);
    }
  }

  const businessColumns: DataTableColumn<AdminBusinessRow>[] = [
    {
      key: "name",
      header: "Business",
      hideable: false,
      cell: (b) => (
        <button onClick={() => router.push(`/admin/workspaces/businesses/${b.id}`)} className="block text-left hover:text-steel-blue dark:hover:text-sky-accent">
          <p className="font-medium text-charcoal dark:text-dark-text">{b.name}</p>
        </button>
      ),
    },
    {
      key: "ownerEmail",
      header: "Owner",
      cell: (b) => (
        <Link href={`/admin/accounts/${b.ownerAccountId}`} className="text-steel-blue hover:underline dark:text-sky-accent">
          {b.ownerEmail}
        </Link>
      ),
    },
    { key: "planName", header: "Plan", cell: (b) => b.planName },
    { key: "status", header: "Status", cell: (b) => <StatusCell status={b.status} /> },
    { key: "staffCount", header: "Staff", cell: (b) => b.staffCount },
    { key: "productCount", header: "Products", cell: (b) => b.productCount },
    { key: "createdAt", header: "Created", cell: (b) => <Timestamp iso={b.createdAt} /> },
  ];

  const familyColumns: DataTableColumn<AdminFamilyRow>[] = [
    {
      key: "name",
      header: "Family",
      hideable: false,
      cell: (f) => (
        <button onClick={() => router.push(`/admin/workspaces/families/${f.id}`)} className="block text-left hover:text-steel-blue dark:hover:text-sky-accent">
          <p className="font-medium text-charcoal dark:text-dark-text">{f.name}</p>
        </button>
      ),
    },
    {
      key: "ownerEmail",
      header: "Owner",
      cell: (f) => (
        <Link href={`/admin/accounts/${f.ownerAccountId}`} className="text-steel-blue hover:underline dark:text-sky-accent">
          {f.ownerEmail}
        </Link>
      ),
    },
    { key: "planName", header: "Plan", cell: (f) => f.planName },
    { key: "status", header: "Status", cell: (f) => <StatusCell status={f.status} /> },
    { key: "memberCount", header: "Members", cell: (f) => f.memberCount },
    { key: "createdAt", header: "Created", cell: (f) => <Timestamp iso={f.createdAt} /> },
  ];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Workspaces" description="Every business and family workspace on the platform.">
        <Button variant="outline" onClick={handleExport} disabled={!activeQuery.data?.data.length}>
          <Download size={14} />
          Export CSV
        </Button>
      </PageHeader>

      <Tabs value={tab} onValueChange={(v) => { setTab(v as typeof tab); setPage(1); }}>
        <TabsList>
          <TabsTrigger value="businesses"><Building2 size={14} />Businesses</TabsTrigger>
          <TabsTrigger value="families"><Users size={14} />Families</TabsTrigger>
        </TabsList>

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <SearchInput value={owner} onChange={(v) => { setOwner(v); setPage(1); }} placeholder="Search by owner email..." />
          <Select value={status} onValueChange={(v) => { setStatus(v); setPage(1); }}>
            <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              <SelectItem value="ACTIVE">Active</SelectItem>
              <SelectItem value="SUSPENDED">Suspended</SelectItem>
            </SelectContent>
          </Select>
          <Select value={planName} onValueChange={(v) => { setPlanName(v); setPage(1); }}>
            <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All plans</SelectItem>
              {PLAN_OPTIONS.map((p) => (
                <SelectItem key={p} value={p}>{p}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <TabsContent value="businesses" className="mt-4">
          <DataTable
            columns={businessColumns}
            data={businessesQuery.data?.data ?? []}
            getRowId={(b) => b.id}
            page={page}
            pageSize={PAGE_SIZE}
            total={businessesQuery.data?.meta.total ?? 0}
            onPageChange={setPage}
            isLoading={businessesQuery.isLoading}
            isError={businessesQuery.isError}
            onRetry={() => businessesQuery.refetch()}
            emptyIcon={Building2}
            emptyTitle="No businesses found"
          />
        </TabsContent>
        <TabsContent value="families" className="mt-4">
          <DataTable
            columns={familyColumns}
            data={familiesQuery.data?.data ?? []}
            getRowId={(f) => f.id}
            page={page}
            pageSize={PAGE_SIZE}
            total={familiesQuery.data?.meta.total ?? 0}
            onPageChange={setPage}
            isLoading={familiesQuery.isLoading}
            isError={familiesQuery.isError}
            onRetry={() => familiesQuery.refetch()}
            emptyIcon={Users}
            emptyTitle="No families found"
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}
