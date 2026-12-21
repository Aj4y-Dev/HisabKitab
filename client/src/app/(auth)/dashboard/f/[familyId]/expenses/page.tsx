"use client";

/**
 * Page pattern: filterable DataTable + category breakdown chart, same
 * shape as the business Expenses page — the data (dated, categorized
 * money-out rows) is identical in kind, just family-scoped.
 */
import { useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { Receipt, PlusCircle, Users as SharedIcon } from "lucide-react";
import PageHeader from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import DataTable, { type DataTableColumn } from "@/components/ui/data-table";
import DateRangePicker from "@/components/ui/date-range-picker";
import type { DateRange } from "@/components/ui/calendar";
import ConfirmDialog from "@/components/ui/confirm-dialog";
import ChartWrapper from "@/components/ui/chart-wrapper";
import StatusBadge from "@/components/ui/status-badge";
import { useToast } from "@/components/ui/toast";
import {
  useFamilyExpenses,
  useFamilyExpensesSummary,
  useCreateFamilyExpense,
  useUpdateFamilyExpense,
  useDeleteFamilyExpense,
  useInvalidateFamilyExpenses,
  type FamilyExpenseWithWarnings,
} from "@/features/family-expenses/hooks";
import { useFamilyMembers } from "@/features/family-members/hooks";
import ExpenseForm from "@/features/family-expenses/components/expense-form";
import { EXPENSE_CATEGORIES, EXPENSE_PAYMENT_METHOD_LABELS } from "@/features/family/constants";
import { formatMoney } from "@/utils/format";
import type { FamilyExpense } from "@/api/generated/models/familyExpense";

export default function ExpensesPage() {
  const { familyId } = useParams<{ familyId: string }>();
  const { toast } = useToast();
  const { data: members } = useFamilyMembers(familyId);

  const [categoryFilter, setCategoryFilter] = useState("all");
  const [memberFilter, setMemberFilter] = useState("all");
  const [methodFilter, setMethodFilter] = useState("all");
  const [sharedOnly, setSharedOnly] = useState(false);
  const [range, setRange] = useState<DateRange>({ from: null, to: null });
  const [page, setPage] = useState(1);
  const pageSize = 25;
  const [dialog, setDialog] = useState<"create" | FamilyExpense | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<FamilyExpense | null>(null);

  const params = { from: range.from?.toISOString(), to: range.to?.toISOString() };
  const { data: expenses, isLoading, isError, refetch } = useFamilyExpenses(familyId, params);
  const { data: summary } = useFamilyExpensesSummary(familyId, params);
  const createExpense = useCreateFamilyExpense(familyId);
  const updateExpense = useUpdateFamilyExpense(familyId);
  const deleteExpense = useDeleteFamilyExpense(familyId);
  const invalidate = useInvalidateFamilyExpenses(familyId);

  const filtered = useMemo(() => {
    let items = expenses ?? [];
    if (categoryFilter !== "all") items = items.filter((e) => e.category === categoryFilter);
    if (memberFilter !== "all") items = items.filter((e) => e.memberId === memberFilter);
    if (methodFilter !== "all") items = items.filter((e) => e.paymentMethod === methodFilter);
    if (sharedOnly) items = items.filter((e) => e.isShared);
    return items;
  }, [expenses, categoryFilter, memberFilter, methodFilter, sharedOnly]);
  const pageItems = filtered.slice((page - 1) * pageSize, page * pageSize);

  function memberName(id: string | null) {
    if (!id) return "Shared";
    return members?.find((m) => m.id === id)?.name ?? "Unknown";
  }

  function warnAboutBudgets(result: FamilyExpenseWithWarnings) {
    for (const w of result.budgetWarnings ?? []) {
      toast({
        title: `Over budget: ${w.category}`,
        description: `This pushes ${w.category} to ${formatMoney(w.spent)}, Rs ${w.overBy.toLocaleString("en-IN")} over the ${formatMoney(w.limitAmount)} limit.`,
        variant: "warning",
      });
    }
  }

  async function handleCreate(values: Parameters<typeof createExpense.mutateAsync>[0]) {
    const result = await createExpense.mutateAsync(values);
    invalidate();
    toast({ title: "Expense logged", variant: "success" });
    warnAboutBudgets(result);
    setDialog(null);
  }
  async function handleUpdate(id: string, values: Parameters<typeof createExpense.mutateAsync>[0]) {
    const result = await updateExpense.mutateAsync({ id, data: values });
    invalidate();
    toast({ title: "Expense updated", variant: "success" });
    warnAboutBudgets(result);
    setDialog(null);
  }
  async function handleDelete() {
    if (!deleteTarget) return;
    await deleteExpense.mutateAsync(deleteTarget.id);
    invalidate();
    toast({ title: "Expense deleted", variant: "success" });
    setDeleteTarget(null);
  }

  const columns: DataTableColumn<FamilyExpense>[] = [
    { key: "date", header: "Date", cell: (e) => new Date(e.date).toLocaleDateString("en-US", { day: "numeric", month: "short", year: "numeric" }) },
    { key: "category", header: "Category", cell: (e) => e.category },
    { key: "amount", header: "Amount", cell: (e) => formatMoney(e.amount) },
    { key: "paidBy", header: "Paid by", cell: (e) => memberName(e.memberId) },
    {
      key: "shared",
      header: "Shared",
      cell: (e) => (e.isShared ? <StatusBadge label="Shared" variant="info" /> : "—"),
    },
    { key: "method", header: "Method", cell: (e) => EXPENSE_PAYMENT_METHOD_LABELS[e.paymentMethod] ?? e.paymentMethod },
  ];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Expenses" description="Household spending, by category.">
        <Button onClick={() => setDialog("create")}>
          <PlusCircle size={16} />
          Add expense
        </Button>
      </PageHeader>

      <Card>
        <CardHeader><CardTitle>Spending by category</CardTitle></CardHeader>
        <CardContent>
          {summary && summary.byCategory.length > 0 ? (
            <ChartWrapper
              data={summary.byCategory.map((c) => ({ category: c.category, total: c.total }))}
              xKey="category"
              series={[{ key: "total", label: "Total", type: "bar" }]}
              height={260}
            />
          ) : (
            <p className="py-8 text-center text-sm text-muted-foreground">No expenses in this range yet.</p>
          )}
        </CardContent>
      </Card>

      <div className="flex flex-wrap items-center gap-3">
        <Select value={categoryFilter} onValueChange={(v) => { setCategoryFilter(v); setPage(1); }}>
          <SelectTrigger aria-label="Filter by category" className="w-44"><SelectValue placeholder="All categories" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All categories</SelectItem>
            {EXPENSE_CATEGORIES.map((c) => (
              <SelectItem key={c} value={c}>{c}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={memberFilter} onValueChange={(v) => { setMemberFilter(v); setPage(1); }}>
          <SelectTrigger aria-label="Filter by member" className="w-40"><SelectValue placeholder="All members" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All members</SelectItem>
            {(members ?? []).map((m) => (
              <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={methodFilter} onValueChange={(v) => { setMethodFilter(v); setPage(1); }}>
          <SelectTrigger aria-label="Filter by payment method" className="w-40"><SelectValue placeholder="All methods" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All methods</SelectItem>
            {Object.entries(EXPENSE_PAYMENT_METHOD_LABELS).map(([key, label]) => (
              <SelectItem key={key} value={key}>{label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button variant={sharedOnly ? "default" : "outline"} size="sm" onClick={() => { setSharedOnly((v) => !v); setPage(1); }}>
          <SharedIcon size={14} />
          Shared only
        </Button>
        <DateRangePicker value={range} onChange={(r) => { setRange(r); setPage(1); }} />
      </div>

      <DataTable
        columns={columns}
        data={pageItems}
        getRowId={(e) => e.id}
        page={page}
        pageSize={pageSize}
        total={filtered.length}
        onPageChange={setPage}
        rowActions={(e) => [
          { label: "Edit", onClick: () => setDialog(e) },
          { label: "Delete", destructive: true, onClick: () => setDeleteTarget(e) },
        ]}
        isLoading={isLoading}
        isError={isError}
        onRetry={() => refetch()}
        emptyIcon={Receipt}
        emptyTitle="No expenses found"
        emptyDescription={categoryFilter !== "all" || memberFilter !== "all" ? "Try changing your filters." : "Log your first expense to see it here."}
        renderCard={(e) => (
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <p className="font-medium text-charcoal dark:text-dark-text">{e.category}</p>
              <span className="font-semibold">{formatMoney(e.amount)}</span>
            </div>
            <p className="text-xs text-muted-foreground">{memberName(e.memberId)} · {EXPENSE_PAYMENT_METHOD_LABELS[e.paymentMethod] ?? e.paymentMethod}</p>
            <p className="text-xs text-muted-foreground">{new Date(e.date).toLocaleDateString("en-US", { day: "numeric", month: "short", year: "numeric" })}</p>
          </div>
        )}
      />

      <Dialog open={dialog !== null} onOpenChange={(o) => !o && setDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{dialog === "create" ? "Add expense" : "Edit expense"}</DialogTitle>
          </DialogHeader>
          <ExpenseForm
            members={members ?? []}
            expense={dialog && dialog !== "create" ? dialog : undefined}
            isSubmitting={createExpense.isPending || updateExpense.isPending}
            onCancel={() => setDialog(null)}
            onSubmit={(values) => (dialog && dialog !== "create" ? handleUpdate(dialog.id, values) : handleCreate(values))}
          />
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Delete this expense?"
        message="This can't be undone."
      />
    </div>
  );
}
