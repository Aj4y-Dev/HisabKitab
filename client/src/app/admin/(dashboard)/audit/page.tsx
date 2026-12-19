"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { History, Lock, Download } from "lucide-react";
import PageHeader from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import SearchInput from "@/components/ui/search-input";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import DataTable, { type DataTableColumn } from "@/components/ui/data-table";
import DateRangePicker from "@/components/ui/date-range-picker";
import type { DateRange } from "@/components/ui/calendar";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import StatusBadge from "@/components/ui/status-badge";
import NoViewAccess from "@/components/ui/no-view-access";
import { useAdminPermissions } from "@/features/admin-permissions/use-admin-permissions";
import { useAdminAuditList, useAdminAuditDetail } from "@/features/admin-audit/hooks";
import { useAdminAdminsList } from "@/features/admin-admins/hooks";
import { actionLabel } from "@/features/admin-permissions/matrix";
import Timestamp from "@/components/admin/timestamp";
import { buildCsv, downloadCsv } from "@/utils/csv";
import type { AdminAuditLogRow } from "@/api/admin-types";

const TARGET_TYPES = ["account", "workspace", "subscription", "plan", "payment", "admin", "job"];
const PAGE_SIZE = 25;

function humanAction(row: { action: string; targetType: string | null; targetId: string | null }): string {
  const [resource, verb] = row.action.split(".");
  const verbLabel = verb ? actionLabel(verb).toLowerCase() : row.action;
  const target = row.targetId ? ` ${row.targetType ?? ""} ${row.targetId}`.trim() : "";
  return `${verbLabel.charAt(0).toUpperCase() + verbLabel.slice(1)}${target ? ` ${target}` : ""} (${resource})`;
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between border-b border-border py-2.5 text-sm last:border-0 dark:border-dark-border">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-medium text-foreground">{value}</span>
    </div>
  );
}

function diffKeys(before: Record<string, unknown> | null, after: Record<string, unknown> | null): Set<string> {
  const changed = new Set<string>();
  const keys = new Set([...Object.keys(before ?? {}), ...Object.keys(after ?? {})]);
  for (const key of keys) {
    if (JSON.stringify(before?.[key]) !== JSON.stringify(after?.[key])) changed.add(key);
  }
  return changed;
}

function SnapshotBlock({ title, snapshot, changedKeys }: { title: string; snapshot: Record<string, unknown> | null; changedKeys: Set<string> }) {
  const entries = Object.entries(snapshot ?? {});
  return (
    <div>
      <p className="mb-1 font-medium text-muted-foreground">{title}</p>
      {entries.length === 0 ? (
        <p className="rounded-lg bg-muted p-2 text-xs text-muted-foreground dark:bg-dark-surface-2">Not captured</p>
      ) : (
        <div className="flex flex-col gap-0.5 rounded-lg bg-muted p-2 dark:bg-dark-surface-2">
          {entries.map(([key, value]) => (
            <div key={key} className={`flex justify-between gap-2 rounded px-1 py-0.5 text-xs ${changedKeys.has(key) ? "bg-marigold-light dark:bg-marigold/20" : ""}`}>
              <span className="text-muted-foreground">{key}</span>
              <span className="font-mono text-foreground">{JSON.stringify(value)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function AuditDetailDrawer({ id, onClose }: { id: string | null; onClose: () => void }) {
  const { data: detail } = useAdminAuditDetail(id ?? "");
  const changedKeys = detail ? diffKeys(detail.before, detail.after) : new Set<string>();

  return (
    <Sheet open={!!id} onOpenChange={(o) => !o && onClose()}>
      <SheetContent>
        {detail && (
          <>
            <SheetHeader>
              <SheetTitle>{humanAction(detail)}</SheetTitle>
              <SheetDescription>Admin audit entry details.</SheetDescription>
            </SheetHeader>
            <div className="px-4">
              <DetailRow label="Admin" value={detail.adminEmail} />
              <DetailRow label="Action" value={detail.action} />
              <DetailRow label="Outcome" value={`${detail.outcome} (${detail.statusCode})`} />
              <DetailRow label="IP address" value={detail.ipAddress ?? "—"} />
              <DetailRow label="Time" value={new Date(detail.createdAt).toLocaleString("en-US")} />
              {detail.reason && <DetailRow label="Reason" value={detail.reason} />}
              {(detail.before || detail.after) && (
                <div className="mt-4 flex flex-col gap-3">
                  <div className="flex items-center gap-2 text-xs font-semibold text-muted-foreground">
                    <Lock size={12} />
                    Before / after — changed fields highlighted
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <SnapshotBlock title="Before" snapshot={detail.before} changedKeys={changedKeys} />
                    <SnapshotBlock title="After" snapshot={detail.after} changedKeys={changedKeys} />
                  </div>
                </div>
              )}
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}

function AdminAuditPageInner() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { can } = useAdminPermissions();
  const canView = can("audit", "read");

  const q = searchParams.get("q") ?? "";
  const targetType = searchParams.get("targetType") ?? "all";
  const action = searchParams.get("action") ?? "all";
  const outcome = searchParams.get("outcome") ?? "all";
  const targetId = searchParams.get("targetId") ?? "";
  const adminId = searchParams.get("adminId") ?? "all";
  const from = searchParams.get("from") ?? "";
  const to = searchParams.get("to") ?? "";
  const page = Number(searchParams.get("page") ?? "1");
  const [detailId, setDetailId] = useState<string | null>(null);

  const { data: admins } = useAdminAdminsList({ page: 1, limit: 100 });

  function setParams(next: Record<string, string | undefined>) {
    const sp = new URLSearchParams(searchParams.toString());
    for (const [key, value] of Object.entries(next)) {
      if (value === undefined || value === "" || value === "all") sp.delete(key);
      else sp.set(key, value);
    }
    if (!("page" in next)) sp.delete("page");
    router.push(`${pathname}?${sp.toString()}`);
  }

  const { data, isLoading, isError, refetch } = useAdminAuditList({
    page,
    limit: PAGE_SIZE,
    targetType: targetType === "all" ? undefined : targetType,
    targetId: targetId || undefined,
    adminId: adminId === "all" ? undefined : adminId,
    action: action === "all" ? undefined : action,
    outcome: outcome === "all" ? undefined : outcome,
    from: from || undefined,
    to: to || undefined,
  });

  if (!canView) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Audit Log" description="Every mutating action taken by any admin." />
        <NoViewAccess resource="audit" />
      </div>
    );
  }

  const filtered = (data?.data ?? []).filter((r) => (q ? r.adminEmail.toLowerCase().includes(q.toLowerCase()) || r.action.toLowerCase().includes(q.toLowerCase()) : true));
  const uniqueActions = [...new Set((data?.data ?? []).map((r) => r.action))];

  function handleExport() {
    if (!filtered.length) return;
    const csv = buildCsv(filtered, [
      { header: "Time", value: (r) => r.createdAt },
      { header: "Admin", value: (r) => r.adminEmail },
      { header: "Action", value: (r) => r.action },
      { header: "Target type", value: (r) => r.targetType ?? "" },
      { header: "Target ID", value: (r) => r.targetId ?? "" },
      { header: "Outcome", value: (r) => r.outcome },
      { header: "Status code", value: (r) => String(r.statusCode) },
      { header: "IP address", value: (r) => r.ipAddress },
    ]);
    downloadCsv(`audit-log-page-${page}.csv`, csv);
  }

  const columns: DataTableColumn<AdminAuditLogRow>[] = [
    { key: "createdAt", header: "Time", cell: (r) => <Timestamp iso={r.createdAt} /> },
    { key: "adminEmail", header: "Admin", cell: (r) => r.adminEmail },
    { key: "action", header: "Action", cell: (r) => humanAction(r) },
    {
      key: "outcome",
      header: "Outcome",
      cell: (r) => (
        <StatusBadge
          label={`${r.outcome === "success" ? "Success" : "Failure"} (${r.statusCode})`}
          className={r.outcome === "success" ? "bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400" : "bg-red-50 dark:bg-red-500/15 text-red-600 dark:text-red-400"}
        />
      ),
    },
    { key: "ipAddress", header: "IP", cell: (r) => r.ipAddress },
  ];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Audit Log" description="Every mutating action taken by any admin.">
        <Button variant="outline" onClick={handleExport} disabled={!filtered.length}>
          <Download size={14} />
          Export CSV
        </Button>
      </PageHeader>

      <div className="flex flex-wrap items-center gap-3">
        <SearchInput value={q} onChange={(v) => setParams({ q: v })} placeholder="Search by admin or action..." />
        <SearchInput value={targetId} onChange={(v) => setParams({ targetId: v })} placeholder="Target ID..." />
        <Select value={adminId} onValueChange={(v) => setParams({ adminId: v })}>
          <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All admins</SelectItem>
            {(admins?.data ?? []).map((a) => (
              <SelectItem key={a.id} value={a.id}>{a.fullName}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={targetType} onValueChange={(v) => setParams({ targetType: v })}>
          <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All target types</SelectItem>
            {TARGET_TYPES.map((t) => (
              <SelectItem key={t} value={t}>{t}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={action} onValueChange={(v) => setParams({ action: v })}>
          <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All actions</SelectItem>
            {uniqueActions.map((a) => (
              <SelectItem key={a} value={a}>{a}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={outcome} onValueChange={(v) => setParams({ outcome: v })}>
          <SelectTrigger className="w-32"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All outcomes</SelectItem>
            <SelectItem value="success">Success</SelectItem>
            <SelectItem value="failure">Failure</SelectItem>
          </SelectContent>
        </Select>
        <DateRangePicker
          value={{ from: from ? new Date(from) : null, to: to ? new Date(to) : null }}
          onChange={(r: DateRange) => setParams({ from: r.from?.toISOString(), to: r.to?.toISOString() })}
        />
      </div>

      <DataTable
        columns={columns}
        data={filtered}
        getRowId={(r) => r.id}
        page={page}
        pageSize={PAGE_SIZE}
        total={data?.meta.total ?? 0}
        onPageChange={(p) => setParams({ page: String(p) })}
        rowActions={() => [{ label: "View details", onClick: (row) => setDetailId(row.id) }]}
        isLoading={isLoading}
        isError={isError}
        onRetry={() => refetch()}
        emptyIcon={History}
        emptyTitle="No audit entries"
        emptyDescription="Admin actions will show up here."
        renderCard={(r) => (
          <div className="flex flex-col gap-1">
            <p className="font-medium text-charcoal dark:text-dark-text">{humanAction(r)}</p>
            <p className="text-xs text-muted-foreground">{r.adminEmail} · {new Date(r.createdAt).toLocaleString("en-US")}</p>
          </div>
        )}
      />

      <AuditDetailDrawer id={detailId} onClose={() => setDetailId(null)} />
    </div>
  );
}

export default function AdminAuditPage() {
  return (
    <Suspense fallback={null}>
      <AdminAuditPageInner />
    </Suspense>
  );
}
