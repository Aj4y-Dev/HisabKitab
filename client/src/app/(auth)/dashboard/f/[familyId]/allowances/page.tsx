"use client";

/**
 * Page pattern: DataTable for admin/adult (childId, parentId, amount,
 * period, spending limit, start date — a small flat list most families
 * never grow past a handful of rows for); a single prominent card for a
 * child viewer, since the server already narrows their list to their own
 * allowance only (spec: "Child view: their own allowance card only").
 */
import { useState } from "react";
import { useParams } from "next/navigation";
import { Plus, Wallet } from "lucide-react";
import PageHeader from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import DataTable, { type DataTableColumn } from "@/components/ui/data-table";
import EmptyState from "@/components/ui/empty-state";
import { useToast } from "@/components/ui/toast";
import { useFamilyAllowances, useCreateFamilyAllowance, useInvalidateFamilyAllowances } from "@/features/family-allowances/hooks";
import { useFamilyMembers } from "@/features/family-members/hooks";
import { useFamilyDashboard } from "@/features/family-dashboard/hooks";
import AllowanceForm from "@/features/family-allowances/components/allowance-form";
import { formatMoney } from "@/utils/format";
import type { Allowance } from "@/api/generated/models/allowance";

const PERIOD_LABEL: Record<Allowance["period"], string> = { WEEKLY: "Weekly", BIWEEKLY: "Biweekly", MONTHLY: "Monthly" };

export default function AllowancesPage() {
  const { familyId } = useParams<{ familyId: string }>();
  const { toast } = useToast();
  const { data: allowances, isLoading, isError, refetch } = useFamilyAllowances(familyId);
  const { data: members } = useFamilyMembers(familyId);
  const { data: dashboard } = useFamilyDashboard(familyId);
  const createAllowance = useCreateFamilyAllowance(familyId);
  const invalidate = useInvalidateFamilyAllowances(familyId);

  const [dialog, setDialog] = useState(false);
  const [page, setPage] = useState(1);
  const pageSize = 25;

  const isChildViewer = dashboard?.viewerRole === "child";

  function memberName(id: string) {
    return members?.find((m) => m.id === id)?.name ?? "Unknown";
  }

  async function handleCreate(values: Parameters<typeof createAllowance.mutateAsync>[0]) {
    await createAllowance.mutateAsync(values);
    invalidate();
    toast({ title: "Allowance created", variant: "success" });
    setDialog(false);
  }

  if (isChildViewer) {
    const mine = allowances?.[0];
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="My Allowance" description="Your allowance from your parents." />
        {!mine ? (
          <EmptyState icon={Wallet} title="No allowance set up yet" description="Ask a parent to set one up for you." />
        ) : (
          <Card>
            <CardContent className="flex flex-col items-center gap-2 py-8 text-center">
              <p className="text-3xl font-bold text-charcoal dark:text-dark-text">{formatMoney(mine.amount)}</p>
              <p className="text-sm text-muted-foreground">{PERIOD_LABEL[mine.period]}, from {memberName(mine.parentId)}</p>
              {mine.spendingLimit != null && <p className="text-xs text-muted-foreground">Spending limit: {formatMoney(mine.spendingLimit)}</p>}
            </CardContent>
          </Card>
        )}
      </div>
    );
  }

  const columns: DataTableColumn<Allowance>[] = [
    { key: "child", header: "Child", cell: (a) => memberName(a.childId) },
    { key: "parent", header: "Parent", cell: (a) => memberName(a.parentId) },
    { key: "amount", header: "Amount", cell: (a) => formatMoney(a.amount) },
    { key: "period", header: "Period", cell: (a) => PERIOD_LABEL[a.period] },
    { key: "limit", header: "Spending limit", cell: (a) => (a.spendingLimit != null ? formatMoney(a.spendingLimit) : "—") },
    { key: "startDate", header: "Start date", cell: (a) => new Date(a.startDate).toLocaleDateString("en-US", { day: "numeric", month: "short", year: "numeric" }) },
  ];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Allowances" description="What each child gets, and from whom.">
        <Button onClick={() => setDialog(true)}>
          <Plus size={16} />
          New allowance
        </Button>
      </PageHeader>

      <DataTable
        columns={columns}
        data={(allowances ?? []).slice((page - 1) * pageSize, page * pageSize)}
        getRowId={(a) => a.id}
        page={page}
        pageSize={pageSize}
        total={(allowances ?? []).length}
        onPageChange={setPage}
        isLoading={isLoading}
        isError={isError}
        onRetry={() => refetch()}
        emptyIcon={Wallet}
        emptyTitle="No allowances yet"
        emptyDescription="Set up an allowance for a child."
        renderCard={(a) => (
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <p className="font-medium text-charcoal dark:text-dark-text">{memberName(a.childId)}</p>
              <span className="font-semibold">{formatMoney(a.amount)}</span>
            </div>
            <p className="text-xs text-muted-foreground">{PERIOD_LABEL[a.period]} · from {memberName(a.parentId)}</p>
          </div>
        )}
      />

      <Dialog open={dialog} onOpenChange={setDialog}>
        <DialogContent>
          <DialogHeader><DialogTitle>New allowance</DialogTitle></DialogHeader>
          <AllowanceForm members={members ?? []} isSubmitting={createAllowance.isPending} onCancel={() => setDialog(false)} onSubmit={handleCreate} />
        </DialogContent>
      </Dialog>
    </div>
  );
}
