"use client";

/**
 * Page pattern: filterable DataTable + summary cards above, same shape
 * as the business Expenses page — a list of dated money-in/money-out
 * rows is the natural fit for a table, and the per-member summary reuses
 * the same real `.../incomes/summary` endpoint the dashboard's KPI draws
 * from, so the two never disagree.
 */
import { useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { Wallet2, PlusCircle } from "lucide-react";
import PageHeader from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import DataTable, { type DataTableColumn } from "@/components/ui/data-table";
import DateRangePicker from "@/components/ui/date-range-picker";
import type { DateRange } from "@/components/ui/calendar";
import ConfirmDialog from "@/components/ui/confirm-dialog";
import { useToast } from "@/components/ui/toast";
import {
  useFamilyIncomes,
  useFamilyIncomeSummary,
  useCreateFamilyIncome,
  useUpdateFamilyIncome,
  useDeleteFamilyIncome,
  useSetFamilyIncomeRecurringReminder,
  useInvalidateFamilyIncome,
  type RedactedFamilyIncome,
} from "@/features/family-income/hooks";
import { useFamilyMembers } from "@/features/family-members/hooks";
import IncomeForm from "@/features/family-income/components/income-form";
import { INCOME_CATEGORIES } from "@/features/family/constants";
import { formatMoney } from "@/utils/format";
import { adToBs } from "@/utils/nepali-date";

export default function IncomePage() {
  const { familyId } = useParams<{ familyId: string }>();
  const { toast } = useToast();
  const { data: members } = useFamilyMembers(familyId);

  const [memberFilter, setMemberFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [range, setRange] = useState<DateRange>({ from: null, to: null });
  const [page, setPage] = useState(1);
  const pageSize = 25;
  const [dialog, setDialog] = useState<"create" | RedactedFamilyIncome | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<RedactedFamilyIncome | null>(null);

  const params = { from: range.from?.toISOString(), to: range.to?.toISOString() };
  const { data: incomes, isLoading, isError, refetch } = useFamilyIncomes(familyId, params);
  const { data: summary } = useFamilyIncomeSummary(familyId, params);
  const createIncome = useCreateFamilyIncome(familyId);
  const updateIncome = useUpdateFamilyIncome(familyId);
  const deleteIncome = useDeleteFamilyIncome(familyId);
  const setReminder = useSetFamilyIncomeRecurringReminder(familyId);
  const invalidate = useInvalidateFamilyIncome(familyId);

  const filtered = useMemo(() => {
    let items = incomes ?? [];
    if (memberFilter !== "all") items = items.filter((i) => i.memberId === memberFilter);
    if (categoryFilter !== "all") items = items.filter((i) => i.category === categoryFilter);
    return items;
  }, [incomes, memberFilter, categoryFilter]);
  const pageItems = filtered.slice((page - 1) * pageSize, page * pageSize);

  function memberName(id: string) {
    return members?.find((m) => m.id === id)?.name ?? "Unknown";
  }

  async function handleCreate(values: Parameters<typeof createIncome.mutateAsync>[0], recurring: boolean) {
    const created = await createIncome.mutateAsync(values);
    invalidate();
    if (recurring) await setReminder.mutateAsync(created.id);
    toast({ title: "Income logged", variant: "success" });
    setDialog(null);
  }
  async function handleUpdate(id: string, values: Parameters<typeof createIncome.mutateAsync>[0]) {
    await updateIncome.mutateAsync({ id, data: values });
    invalidate();
    toast({ title: "Income updated", variant: "success" });
    setDialog(null);
  }
  async function handleDelete() {
    if (!deleteTarget) return;
    await deleteIncome.mutateAsync(deleteTarget.id);
    invalidate();
    toast({ title: "Income entry deleted", variant: "success" });
    setDeleteTarget(null);
  }

  const columns: DataTableColumn<RedactedFamilyIncome>[] = [
    {
      key: "date",
      header: "Date",
      cell: (i) => (
        <div>
          <p className="tabular-nums">{new Date(i.date).toLocaleDateString("en-US", { day: "numeric", month: "short", year: "numeric" })}</p>
          <p className="text-xs text-muted-foreground">{adToBs(new Date(i.date)).format("YYYY MMM D")}</p>
        </div>
      ),
    },
    { key: "member", header: "Member", cell: (i) => memberName(i.memberId) },
    { key: "source", header: "Source", cell: (i) => i.source || "—" },
    { key: "category", header: "Category", cell: (i) => i.category },
    {
      key: "amount",
      header: "Amount",
      cell: (i) => (i.amountHidden ? <span className="text-muted-foreground">Hidden by privacy settings</span> : formatMoney(i.amount ?? 0)),
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Income" description="Money coming into the household.">
        <Button onClick={() => setDialog("create")}>
          <PlusCircle size={16} />
          Add income
        </Button>
      </PageHeader>

      <div className="grid gap-4 sm:grid-cols-2">
        <Card><CardContent className="flex flex-col gap-1">
          <p className="text-xs text-muted-foreground">Total for range</p>
          <p className="text-xl font-semibold">{formatMoney(summary?.total ?? 0)}</p>
        </CardContent></Card>
        <Card>
          <CardHeader><CardTitle className="text-sm">By member</CardTitle></CardHeader>
          <CardContent className="flex flex-col gap-1.5">
            {(summary?.byMember ?? []).filter((m) => m.total !== 0 || m.hidden).map((m) => (
              <div key={m.memberId} className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">{m.memberName}</span>
                <span className="font-medium text-charcoal dark:text-dark-text">{m.hidden ? "Hidden by privacy settings" : formatMoney(m.total ?? 0)}</span>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Select value={memberFilter} onValueChange={(v) => { setMemberFilter(v); setPage(1); }}>
          <SelectTrigger className="w-44"><SelectValue placeholder="All members" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All members</SelectItem>
            {(members ?? []).map((m) => (
              <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={categoryFilter} onValueChange={(v) => { setCategoryFilter(v); setPage(1); }}>
          <SelectTrigger className="w-44"><SelectValue placeholder="All categories" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All categories</SelectItem>
            {INCOME_CATEGORIES.map((c) => (
              <SelectItem key={c} value={c}>{c}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <DateRangePicker value={range} onChange={(r) => { setRange(r); setPage(1); }} />
      </div>

      <DataTable
        columns={columns}
        data={pageItems}
        getRowId={(i) => i.id}
        page={page}
        pageSize={pageSize}
        total={filtered.length}
        onPageChange={setPage}
        rowActions={(i) => [
          { label: "Edit", onClick: () => setDialog(i) },
          { label: "Delete", destructive: true, onClick: () => setDeleteTarget(i) },
        ]}
        isLoading={isLoading}
        isError={isError}
        onRetry={() => refetch()}
        emptyIcon={Wallet2}
        emptyTitle="No income logged"
        emptyDescription="Log salary, business income, or other household income here."
        renderCard={(i) => (
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <p className="font-medium text-charcoal dark:text-dark-text">{i.category}</p>
              <span className="font-semibold">{i.amountHidden ? "Hidden" : formatMoney(i.amount ?? 0)}</span>
            </div>
            <p className="text-xs text-muted-foreground">{memberName(i.memberId)} · {i.source || "—"}</p>
            <p className="text-xs text-muted-foreground">{new Date(i.date).toLocaleDateString("en-US", { day: "numeric", month: "short", year: "numeric" })}</p>
          </div>
        )}
      />

      <Dialog open={dialog !== null} onOpenChange={(o) => !o && setDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{dialog === "create" ? "Add income" : "Edit income"}</DialogTitle>
          </DialogHeader>
          <IncomeForm
            members={members ?? []}
            income={dialog && dialog !== "create" ? dialog : undefined}
            isSubmitting={createIncome.isPending || updateIncome.isPending}
            onCancel={() => setDialog(null)}
            onSubmit={(values, recurring) => (dialog && dialog !== "create" ? handleUpdate(dialog.id, values) : handleCreate(values, recurring))}
          />
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Delete this income entry?"
        message="This can't be undone."
      />
    </div>
  );
}
