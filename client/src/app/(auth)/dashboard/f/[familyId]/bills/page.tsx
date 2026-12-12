"use client";

/**
 * Page pattern: status tabs (Upcoming/Overdue/Paid/All) over a DataTable,
 * same shape as the business Invoices page's status tabs — plus a
 * calendar-grid toggle (a custom month grid, not the date-picker
 * Calendar primitive, since bills need per-day event dots) and a presets
 * row for one-click common household bills.
 */
import { useMemo, useState } from "react";
import { useParams } from "next/navigation";
import {
  startOfMonth,
  endOfMonth,
  startOfWeek,
  endOfWeek,
  eachDayOfInterval,
  isSameMonth,
  isSameDay,
  addMonths,
  subMonths,
  format,
} from "date-fns";
import { Landmark, Plus, ChevronLeft, ChevronRight, LayoutList, CalendarDays } from "lucide-react";
import PageHeader from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import DataTable, { type DataTableColumn } from "@/components/ui/data-table";
import StatusBadge from "@/components/ui/status-badge";
import { useToast } from "@/components/ui/toast";
import {
  useFamilyBills,
  useCreateFamilyBill,
  useMarkFamilyBillPaid,
  useInvalidateFamilyBills,
} from "@/features/family-bills/hooks";
import { useFamilyMembers } from "@/features/family-members/hooks";
import BillForm from "@/features/family-bills/components/bill-form";
import MarkPaidDialog from "@/features/family-bills/components/mark-paid-dialog";
import { BILL_PRESETS } from "@/features/family/constants";
import { formatMoney } from "@/utils/format";
import type { Bill } from "@/api/generated/models/bill";

type Tab = "upcoming" | "overdue" | "paid" | "all";

const STATUS_LABEL: Record<Bill["status"], string> = {
  PENDING: "Pending",
  OVERDUE: "Overdue",
  PAID: "Paid",
  CANCELLED: "Cancelled",
};

const STATUS_BADGE: Record<Bill["status"], string> = {
  PENDING: "bg-pale-blue-grey text-steel-blue dark:bg-dark-surface-2 dark:text-sky-accent",
  OVERDUE: "bg-red-50 text-red-600 dark:bg-red-500/15 dark:text-red-400",
  PAID: "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400",
  CANCELLED: "bg-muted text-muted-foreground",
};

export default function BillsPage() {
  const { familyId } = useParams<{ familyId: string }>();
  const { toast } = useToast();
  const { data: bills, isLoading, isError, refetch } = useFamilyBills(familyId);
  const { data: members } = useFamilyMembers(familyId);
  const createBill = useCreateFamilyBill(familyId);
  const markPaid = useMarkFamilyBillPaid(familyId);
  const invalidate = useInvalidateFamilyBills(familyId);

  const [tab, setTab] = useState<Tab>("upcoming");
  const [page, setPage] = useState(1);
  const pageSize = 25;
  const [view, setView] = useState<"list" | "calendar">("list");
  const [calMonth, setCalMonth] = useState(new Date());
  const [dialog, setDialog] = useState<"create" | { name: string; amount: number; frequency: Bill["frequency"] } | null>(null);
  const [payTarget, setPayTarget] = useState<Bill | null>(null);

  const filtered = useMemo(() => {
    const items = bills ?? [];
    if (tab === "all") return items;
    if (tab === "upcoming") return items.filter((b) => b.status === "PENDING");
    if (tab === "overdue") return items.filter((b) => b.status === "OVERDUE");
    return items.filter((b) => b.status === "PAID");
  }, [bills, tab]);

  function memberName(id: string | null) {
    if (!id) return "—";
    return members?.find((m) => m.id === id)?.name ?? "Unknown";
  }

  async function handleCreate(values: Parameters<typeof createBill.mutateAsync>[0]) {
    await createBill.mutateAsync(values);
    invalidate();
    toast({ title: "Bill added", variant: "success" });
    setDialog(null);
  }
  async function handleMarkPaid(data: Parameters<typeof markPaid.mutateAsync>[0]["data"]) {
    if (!payTarget) return;
    const result = await markPaid.mutateAsync({ id: payTarget.id, data });
    invalidate();
    toast({
      title: "Bill marked paid",
      description: result.nextDue ? `Next due ${new Date(result.nextDue).toLocaleDateString("en-US", { day: "numeric", month: "short", year: "numeric" })}.` : undefined,
      variant: "success",
    });
    setPayTarget(null);
  }

  const columns: DataTableColumn<Bill>[] = [
    { key: "name", header: "Bill", cell: (b) => b.name },
    { key: "amount", header: "Amount", cell: (b) => formatMoney(b.amount) },
    {
      key: "dueDate",
      header: "Due",
      cell: (b) => (
        <span className={b.status === "OVERDUE" ? "font-medium text-red-600 dark:text-red-400" : undefined}>
          {new Date(b.dueDate).toLocaleDateString("en-US", { day: "numeric", month: "short", year: "numeric" })}
        </span>
      ),
    },
    { key: "paidBy", header: "Paid by", cell: (b) => memberName(b.paidBy) },
    { key: "status", header: "Status", cell: (b) => <StatusBadge label={STATUS_LABEL[b.status]} className={STATUS_BADGE[b.status]} /> },
  ];

  const calStart = startOfWeek(startOfMonth(calMonth));
  const calEnd = endOfWeek(endOfMonth(calMonth));
  const calDays = eachDayOfInterval({ start: calStart, end: calEnd });
  const billsByDay = (bills ?? []).filter((b) => b.status !== "CANCELLED");

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Bills" description="Recurring household bills, upcoming and overdue.">
        <Button onClick={() => setDialog("create")}>
          <Plus size={16} />
          Add bill
        </Button>
      </PageHeader>

      <div className="flex flex-wrap gap-2">
        {BILL_PRESETS.map((preset) => (
          <Button key={preset.name} variant="outline" size="sm" onClick={() => setDialog({ name: preset.name, amount: preset.amount, frequency: preset.frequency })}>
            + {preset.name}
          </Button>
        ))}
      </div>

      <div className="flex items-center justify-between">
        <Tabs value={tab} onValueChange={(v) => { setTab(v as Tab); setPage(1); }}>
          <TabsList>
            <TabsTrigger value="upcoming">Upcoming</TabsTrigger>
            <TabsTrigger value="overdue">Overdue</TabsTrigger>
            <TabsTrigger value="paid">Paid</TabsTrigger>
            <TabsTrigger value="all">All</TabsTrigger>
          </TabsList>
        </Tabs>
        <div className="flex items-center gap-1 rounded-lg border border-border p-1 dark:border-dark-border">
          <Button variant={view === "list" ? "default" : "ghost"} size="icon-sm" onClick={() => setView("list")} aria-label="List view">
            <LayoutList size={14} />
          </Button>
          <Button variant={view === "calendar" ? "default" : "ghost"} size="icon-sm" onClick={() => setView("calendar")} aria-label="Calendar view">
            <CalendarDays size={14} />
          </Button>
        </div>
      </div>

      {view === "list" ? (
        <DataTable
          columns={columns}
          data={filtered.slice((page - 1) * pageSize, page * pageSize)}
          getRowId={(b) => b.id}
          page={page}
          pageSize={pageSize}
          total={filtered.length}
          onPageChange={setPage}
          rowActions={(b) => (b.status === "PENDING" || b.status === "OVERDUE" ? [{ label: "Mark paid", onClick: () => setPayTarget(b) }] : [])}
          isLoading={isLoading}
          isError={isError}
          onRetry={() => refetch()}
          emptyIcon={Landmark}
          emptyTitle="Nothing here"
          emptyDescription="No bills in this view."
          renderCard={(b) => (
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-2">
                <p className="font-medium text-charcoal dark:text-dark-text">{b.name}</p>
                <span className="font-semibold">{formatMoney(b.amount)}</span>
              </div>
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>Due {new Date(b.dueDate).toLocaleDateString("en-US", { day: "numeric", month: "short", year: "numeric" })}</span>
                <StatusBadge label={STATUS_LABEL[b.status]} className={STATUS_BADGE[b.status]} />
              </div>
              {(b.status === "PENDING" || b.status === "OVERDUE") && (
                <Button size="sm" variant="outline" onClick={() => setPayTarget(b)}>Mark paid</Button>
              )}
            </div>
          )}
        />
      ) : (
        <Card>
          <CardContent>
            <div className="mb-3 flex items-center justify-between">
              <Button variant="ghost" size="icon-sm" onClick={() => setCalMonth((m) => subMonths(m, 1))} aria-label="Previous month"><ChevronLeft size={16} /></Button>
              <span className="text-sm font-semibold text-charcoal dark:text-dark-text">{format(calMonth, "MMMM yyyy")}</span>
              <Button variant="ghost" size="icon-sm" onClick={() => setCalMonth((m) => addMonths(m, 1))} aria-label="Next month"><ChevronRight size={16} /></Button>
            </div>
            <div className="grid grid-cols-7 gap-1 text-center text-xs text-muted-foreground">
              {["S", "M", "T", "W", "T", "F", "S"].map((d, i) => <div key={i} className="py-1">{d}</div>)}
            </div>
            <div className="grid grid-cols-7 gap-1">
              {calDays.map((day) => {
                const dayBills = billsByDay.filter((b) => isSameDay(new Date(b.dueDate), day));
                return (
                  <div
                    key={day.toISOString()}
                    className={`min-h-[64px] rounded-lg border border-border p-1.5 text-xs dark:border-dark-border ${!isSameMonth(day, calMonth) ? "opacity-40" : ""}`}
                  >
                    <p className="mb-1 text-right text-[11px] text-muted-foreground">{format(day, "d")}</p>
                    <div className="flex flex-col gap-0.5">
                      {dayBills.map((b) => {
                        const chipClass = `truncate rounded px-1 py-0.5 text-left text-[10px] font-medium ${b.status === "OVERDUE" ? "bg-red-100 text-red-700 dark:bg-red-500/20 dark:text-red-300" : b.status === "PAID" ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300" : "bg-pale-blue-grey text-steel-blue dark:bg-dark-surface-2 dark:text-sky-accent"}`;
                        const actionable = b.status === "PENDING" || b.status === "OVERDUE";
                        return actionable ? (
                          <button key={b.id} onClick={() => setPayTarget(b)} className={chipClass}>
                            {b.name} <span className="sr-only">— {STATUS_LABEL[b.status]}, click to mark paid</span>
                          </button>
                        ) : (
                          <span key={b.id} className={chipClass}>
                            {b.name} <span className="sr-only">— {STATUS_LABEL[b.status]}</span>
                          </span>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      )}

      <Dialog open={dialog !== null} onOpenChange={(o) => !o && setDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add bill</DialogTitle>
          </DialogHeader>
          <BillForm
            key={dialog === "create" ? "create" : dialog?.name}
            initial={dialog && dialog !== "create" ? { name: dialog.name, amount: dialog.amount, frequency: dialog.frequency, dueDate: new Date().toISOString().slice(0, 10) } : undefined}
            isSubmitting={createBill.isPending}
            onCancel={() => setDialog(null)}
            onSubmit={handleCreate}
          />
        </DialogContent>
      </Dialog>

      <MarkPaidDialog
        bill={payTarget}
        members={members ?? []}
        isSubmitting={markPaid.isPending}
        onClose={() => setPayTarget(null)}
        onSubmit={handleMarkPaid}
      />
    </div>
  );
}
