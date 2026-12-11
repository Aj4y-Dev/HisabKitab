"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { History, Lock } from "lucide-react";
import PageHeader from "@/components/ui/page-header";
import SearchInput from "@/components/ui/search-input";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select";
import DataTable, { type DataTableColumn } from "@/components/ui/data-table";
import DateRangePicker from "@/components/ui/date-range-picker";
import type { DateRange } from "@/components/ui/calendar";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import { usePermissions } from "@/features/permissions/use-permissions";
import { useAuditLog } from "@/features/audit-log/hooks";
import { useStaffList } from "@/features/staff/hooks";
import type { AuditLogEntry } from "@/api/manual-types";

const ENTITY_TYPES = ["invoice", "product", "purchase", "customer", "supplier", "expense", "staff", "business"];

const ENTITY_ROUTE: Record<string, (businessId: string, entityId: string) => string> = {
  invoice: (b, id) => `/dashboard/b/${b}/invoices/${id}`,
  product: (b, id) => `/dashboard/b/${b}/products/${id}`,
  purchase: (b, id) => `/dashboard/b/${b}/purchases/${id}`,
  customer: (b, id) => `/dashboard/b/${b}/customers/${id}`,
  supplier: (b, id) => `/dashboard/b/${b}/suppliers/${id}`,
};

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between border-b border-border py-2.5 text-sm last:border-0 dark:border-dark-border">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-medium text-foreground">{value}</span>
    </div>
  );
}

export default function AuditLogPage() {
  const { businessId } = useParams<{ businessId: string }>();
  const { can } = usePermissions(businessId);
  const isOwnerOrAdmin = can("staff", "delete"); // proxy for owner/admin — see docs/backend-gaps.md

  const [search, setSearch] = useState("");
  const [actorId, setActorId] = useState("all");
  const [action, setAction] = useState("all");
  const [entityType, setEntityType] = useState("all");
  const [range, setRange] = useState<DateRange>({ from: null, to: null });
  const [page, setPage] = useState(1);
  const pageSize = 25;
  const [detail, setDetail] = useState<AuditLogEntry | null>(null);

  const { data: staff } = useStaffList(businessId);
  const { data, isLoading, isError, refetch } = useAuditLog(businessId, {
    page,
    limit: pageSize,
    actorId: actorId === "all" ? undefined : actorId,
    action: action === "all" ? undefined : action,
    entityType: entityType === "all" ? undefined : entityType,
    from: range.from?.toISOString(),
    to: range.to?.toISOString(),
  });

  if (!isOwnerOrAdmin) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Audit log" description="Who did what, and when." />
        <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border py-16 text-center dark:border-dark-border">
          <Lock size={24} className="text-muted-foreground" />
          <p className="text-sm font-semibold text-charcoal dark:text-dark-text">Owner and admin only</p>
          <p className="max-w-xs text-xs text-muted-foreground">Ask the business owner for access if you need to review this log.</p>
        </div>
      </div>
    );
  }

  const filtered = (data?.data ?? []).filter((e) =>
    search ? e.actionLabel.toLowerCase().includes(search.toLowerCase()) || e.actorName.toLowerCase().includes(search.toLowerCase()) : true,
  );

  const uniqueActions = [...new Set((data?.data ?? []).map((e) => e.action))];

  const columns: DataTableColumn<AuditLogEntry>[] = [
    {
      key: "createdAt",
      header: "Time",
      cell: (e) => (
        <div>
          <p className="tabular-nums">{new Date(e.createdAt).toLocaleDateString("en-US", { day: "numeric", month: "short", year: "numeric" })}</p>
          <p className="text-xs text-muted-foreground">{new Date(e.createdAt).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}</p>
        </div>
      ),
    },
    { key: "actor", header: "Actor", cell: (e) => e.actorName },
    {
      key: "action",
      header: "Action",
      cell: (e) => {
        const route = ENTITY_ROUTE[e.entityType];
        if (route && e.entityId) {
          return (
            <Link href={route(businessId, e.entityId)} className="hover:text-steel-blue dark:hover:text-sky-accent" onClick={(ev) => ev.stopPropagation()}>
              {e.actionLabel}
            </Link>
          );
        }
        return e.actionLabel;
      },
    },
    { key: "ip", header: "IP", cell: (e) => e.ip },
    { key: "device", header: "Device", cell: (e) => e.device },
  ];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Audit log" description="Who did what, and when — owner and admin only." />

      <div className="flex flex-wrap items-center gap-3">
        <SearchInput value={search} onChange={setSearch} placeholder="Search action or actor..." />
        <Select value={actorId} onValueChange={(v) => { setActorId(v); setPage(1); }}>
          <SelectTrigger className="w-40"><SelectValue placeholder="All actors" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All actors</SelectItem>
            {(staff ?? []).map((s) => (
              <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={action} onValueChange={(v) => { setAction(v); setPage(1); }}>
          <SelectTrigger className="w-44"><SelectValue placeholder="All actions" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All actions</SelectItem>
            {uniqueActions.map((a) => (
              <SelectItem key={a} value={a}>{a}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={entityType} onValueChange={(v) => { setEntityType(v); setPage(1); }}>
          <SelectTrigger className="w-40"><SelectValue placeholder="All entities" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All entities</SelectItem>
            {ENTITY_TYPES.map((t) => (
              <SelectItem key={t} value={t}>{t}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <DateRangePicker value={range} onChange={(r) => { setRange(r); setPage(1); }} />
      </div>

      <DataTable
        columns={columns}
        data={filtered}
        getRowId={(e) => e.id}
        page={page}
        pageSize={pageSize}
        total={data?.meta.total ?? 0}
        onPageChange={setPage}
        rowActions={(e) => [{ label: "View details", onClick: () => setDetail(e) }]}
        isLoading={isLoading}
        isError={isError}
        onRetry={() => refetch()}
        emptyIcon={History}
        emptyTitle="No audit entries"
        emptyDescription="Actions taken in this business will show up here."
        renderCard={(e) => (
          <div className="flex flex-col gap-1">
            <p className="font-medium text-charcoal dark:text-dark-text">{e.actionLabel}</p>
            <p className="text-xs text-muted-foreground">{e.actorName} · {new Date(e.createdAt).toLocaleString("en-US")}</p>
          </div>
        )}
      />

      <Sheet open={!!detail} onOpenChange={(o) => !o && setDetail(null)}>
        <SheetContent>
          {detail && (
            <>
              <SheetHeader>
                <SheetTitle>{detail.actionLabel}</SheetTitle>
                <SheetDescription>Audit entry details.</SheetDescription>
              </SheetHeader>
              <div className="px-4">
                <DetailRow label="Actor" value={detail.actorName} />
                <DetailRow label="Action" value={detail.action} />
                <DetailRow label="Entity type" value={detail.entityType} />
                <DetailRow label="IP address" value={detail.ip} />
                <DetailRow label="Device" value={detail.device} />
                <DetailRow label="Time" value={new Date(detail.createdAt).toLocaleString("en-US")} />
                {(detail.before || detail.after) && (
                  <div className="mt-4 flex flex-col gap-3">
                    <div className="flex items-center gap-2 text-xs font-semibold text-muted-foreground">
                      <Lock size={12} />
                      Before / after
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div>
                        <p className="mb-1 font-medium text-muted-foreground">Before</p>
                        <pre className="overflow-x-auto rounded-lg bg-muted p-2 dark:bg-dark-surface-2">{JSON.stringify(detail.before, null, 2)}</pre>
                      </div>
                      <div>
                        <p className="mb-1 font-medium text-muted-foreground">After</p>
                        <pre className="overflow-x-auto rounded-lg bg-muted p-2 dark:bg-dark-surface-2">{JSON.stringify(detail.after, null, 2)}</pre>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}
