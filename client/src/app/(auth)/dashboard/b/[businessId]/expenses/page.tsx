"use client";

import { useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { Receipt, PlusCircle } from "lucide-react";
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
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import DataTable, { type DataTableColumn } from "@/components/ui/data-table";
import DateRangePicker from "@/components/ui/date-range-picker";
import type { DateRange } from "@/components/ui/calendar";
import ConfirmDialog from "@/components/ui/confirm-dialog";
import ChartWrapper from "@/components/ui/chart-wrapper";
import SuspendedGuard from "@/components/ui/suspended-guard";
import NoViewAccess from "@/components/ui/no-view-access";
import { useToast } from "@/components/ui/toast";
import { usePermissions } from "@/features/permissions/use-permissions";
import {
  useExpensesList,
  useExpensesSummary,
  useCreateExpense,
  useUpdateExpense,
  useDeleteExpense,
  useInvalidateExpenses,
  type ExpenseInput,
} from "@/features/expenses/hooks";
import { EXPENSE_CATEGORIES } from "@/features/expenses/constants";
import ExpenseForm from "@/features/expenses/components/expense-form";
import { formatMoney } from "@/utils/format";
import type { Expense } from "@/api/generated/models/expense";

export default function ExpensesPage() {
  const { businessId } = useParams<{ businessId: string }>();
  const { toast } = useToast();
  const { can, effective } = usePermissions(businessId);
  const canCreate = can("expenses", "create");
  const canEdit = can("expenses", "edit");
  const canView = !effective || can("expenses", "view");

  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const [range, setRange] = useState<DateRange>({ from: null, to: null });
  const [page, setPage] = useState(1);
  const pageSize = 25;
  const [dialog, setDialog] = useState<"create" | Expense | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Expense | null>(null);

  const params = { from: range.from?.toISOString(), to: range.to?.toISOString() };
  const { data: expenses, isLoading, isError, refetch } = useExpensesList(businessId, params);
  const { data: summary } = useExpensesSummary(businessId, params);
  const createExpense = useCreateExpense(businessId);
  const updateExpense = useUpdateExpense(businessId);
  const deleteExpense = useDeleteExpense(businessId);
  const invalidateExpenses = useInvalidateExpenses(businessId);

  const filtered = useMemo(() => {
    let items = expenses ?? [];
    const q = search.toLowerCase().trim();
    if (q) items = items.filter((e) => e.category.toLowerCase().includes(q) || e.description.toLowerCase().includes(q));
    if (category !== "all") items = items.filter((e) => e.category === category);
    return items;
  }, [expenses, search, category]);
  const pageItems = filtered.slice((page - 1) * pageSize, page * pageSize);

  const topCategory = summary?.byCategory[0];

  async function handleCreate(values: ExpenseInput) {
    await createExpense.mutateAsync(values);
    invalidateExpenses();
    toast({ title: "Expense logged", variant: "success" });
    setDialog(null);
  }
  async function handleUpdate(id: string, values: ExpenseInput) {
    await updateExpense.mutateAsync({ id, data: values });
    invalidateExpenses();
    toast({ title: "Expense updated", variant: "success" });
    setDialog(null);
  }
  async function handleDelete() {
    if (!deleteTarget) return;
    await deleteExpense.mutateAsync(deleteTarget.id);
    invalidateExpenses();
    toast({ title: "Expense deleted", variant: "success" });
    setDeleteTarget(null);
  }

  const columns: DataTableColumn<Expense>[] = [
    {
      key: "date",
      header: "Date",
      cell: (e) => new Date(e.date).toLocaleDateString("en-US", { day: "numeric", month: "short", year: "numeric" }),
    },
    { key: "category", header: "Category", cell: (e) => e.category },
    { key: "amount", header: "Amount", cell: (e) => formatMoney(e.amount) },
    { key: "description", header: "Description", cell: (e) => e.description || "—" },
    { key: "createdBy", header: "Created by", cell: (e) => e.createdBy },
  ];

  if (!canView) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Expenses" description="Day-to-day shop costs, outside of purchases." />
        <NoViewAccess resource="expenses" />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Expenses" description="Day-to-day shop costs, outside of purchases.">
        {canCreate && (
          <SuspendedGuard>
            <Button onClick={() => setDialog("create")}>
              <PlusCircle size={16} />
              Add expense
            </Button>
          </SuspendedGuard>
        )}
      </PageHeader>

      <div className="grid gap-4 sm:grid-cols-2">
        <Card><CardContent className="flex flex-col gap-1">
          <p className="text-xs text-muted-foreground">Total for range</p>
          <p className="text-xl font-semibold">{formatMoney(summary?.grandTotal ?? 0)}</p>
        </CardContent></Card>
        <Card><CardContent className="flex flex-col gap-1">
          <p className="text-xs text-muted-foreground">Top category</p>
          <p className="text-xl font-semibold">{topCategory ? `${topCategory.category} — ${formatMoney(topCategory.total)}` : "—"}</p>
        </CardContent></Card>
      </div>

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
        <SearchInput value={search} onChange={(v) => { setSearch(v); setPage(1); }} placeholder="Search category or description..." />
        <Select value={category} onValueChange={(v) => { setCategory(v); setPage(1); }}>
          <SelectTrigger className="w-44"><SelectValue placeholder="All categories" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All categories</SelectItem>
            {EXPENSE_CATEGORIES.map((c) => (
              <SelectItem key={c} value={c}>{c}</SelectItem>
            ))}
          </SelectContent>
        </Select>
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
          ...(canEdit ? [{ label: "Edit", onClick: () => setDialog(e) }] : []),
          ...(canEdit ? [{ label: "Delete", destructive: true, onClick: () => setDeleteTarget(e) }] : []),
        ]}
        isLoading={isLoading}
        isError={isError}
        onRetry={() => refetch()}
        emptyIcon={Receipt}
        emptyTitle="No expenses found"
        emptyDescription={search || category !== "all" ? "Try changing your filters." : "Log your first expense to see it here."}
        renderCard={(e) => (
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <p className="font-medium text-charcoal dark:text-dark-text">{e.category}</p>
              <span className="font-semibold">{formatMoney(e.amount)}</span>
            </div>
            <p className="text-xs text-muted-foreground">{e.description || "—"}</p>
            <p className="text-xs text-muted-foreground">
              {new Date(e.date).toLocaleDateString("en-US", { day: "numeric", month: "short", year: "numeric" })} · {e.createdBy}
            </p>
          </div>
        )}
      />

      <Dialog open={dialog !== null} onOpenChange={(o) => !o && setDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{dialog === "create" ? "Add expense" : "Edit expense"}</DialogTitle>
          </DialogHeader>
          <ExpenseForm
            expense={dialog && dialog !== "create" ? dialog : undefined}
            guardNavigation={false}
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
