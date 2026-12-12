"use client";

/**
 * Page pattern: summary cards + DataTable, same shape as the business
 * Suppliers page (balances-with-detail-drilldown) — click a row to open
 * its detail route for payment history and recording a payment.
 */
import { useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { Plus, HandCoins } from "lucide-react";
import PageHeader from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import DataTable, { type DataTableColumn } from "@/components/ui/data-table";
import StatusBadge from "@/components/ui/status-badge";
import { useToast } from "@/components/ui/toast";
import { useFamilyLoans, useCreateFamilyLoan, useInvalidateFamilyLoans } from "@/features/family-loans/hooks";
import { useFamilyMembers } from "@/features/family-members/hooks";
import LoanForm from "@/features/family-loans/components/loan-form";
import { formatMoney } from "@/utils/format";
import type { Loan } from "@/api/generated/models/loan";

export default function LoansPage() {
  const { familyId } = useParams<{ familyId: string }>();
  const router = useRouter();
  const { toast } = useToast();
  const { data: loans, isLoading, isError, refetch } = useFamilyLoans(familyId);
  const { data: members } = useFamilyMembers(familyId);
  const createLoan = useCreateFamilyLoan(familyId);
  const invalidate = useInvalidateFamilyLoans(familyId);

  const [dialog, setDialog] = useState<"create" | null>(null);
  const [page, setPage] = useState(1);
  const pageSize = 25;

  function memberName(id: string | null) {
    if (!id) return "—";
    return members?.find((m) => m.id === id)?.name ?? "Unknown";
  }

  async function handleCreate(values: Parameters<typeof createLoan.mutateAsync>[0]) {
    await createLoan.mutateAsync(values);
    invalidate();
    toast({ title: "Loan added", variant: "success" });
    setDialog(null);
  }

  const totalRemaining = (loans ?? []).reduce((s, l) => s + l.remaining, 0);
  const totalEmi = (loans ?? []).filter((l) => l.status === "ACTIVE").reduce((s, l) => s + (l.emiAmount ?? 0), 0);

  const columns: DataTableColumn<Loan>[] = [
    {
      key: "lender",
      header: "Lender",
      cell: (l) => (
        <Link href={`/dashboard/f/${familyId}/loans/${l.id}`} className="block hover:text-steel-blue dark:hover:text-sky-accent">
          <p className="font-medium">{l.lender || l.type}</p>
          <p className="text-xs text-muted-foreground">{l.type}</p>
        </Link>
      ),
    },
    { key: "borrower", header: "Borrower", cell: (l) => memberName(l.memberId) },
    { key: "principal", header: "Principal", cell: (l) => formatMoney(l.principal) },
    { key: "remaining", header: "Remaining", cell: (l) => formatMoney(l.remaining) },
    { key: "rate", header: "Rate", cell: (l) => (l.interestRate != null ? `${l.interestRate}%` : "—") },
    { key: "emi", header: "EMI", cell: (l) => (l.emiAmount != null ? formatMoney(l.emiAmount) : "—") },
    { key: "nextDue", header: "Next due", cell: (l) => (l.dueDate ? new Date(l.dueDate).toLocaleDateString("en-US", { day: "numeric", month: "short", year: "numeric" }) : "—") },
    {
      key: "status",
      header: "Status",
      cell: (l) => (
        <StatusBadge
          label={l.status === "CLOSED" ? "Closed" : l.status === "DEFAULTED" ? "Defaulted" : "Active"}
          className={l.status === "CLOSED" ? "bg-muted text-muted-foreground" : l.status === "DEFAULTED" ? "bg-red-50 text-red-600 dark:bg-red-500/15 dark:text-red-400" : "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400"}
        />
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Loans" description="Debt this family is paying down.">
        <Button onClick={() => setDialog("create")}>
          <Plus size={16} />
          Add loan
        </Button>
      </PageHeader>

      <div className="grid gap-4 sm:grid-cols-2">
        <Card><CardContent className="flex flex-col gap-1">
          <p className="text-xs text-muted-foreground">Total remaining debt</p>
          <p className="text-xl font-semibold">{formatMoney(totalRemaining)}</p>
        </CardContent></Card>
        <Card><CardContent className="flex flex-col gap-1">
          <p className="text-xs text-muted-foreground">Monthly EMI total</p>
          <p className="text-xl font-semibold">{formatMoney(totalEmi)}</p>
        </CardContent></Card>
      </div>

      <DataTable
        columns={columns}
        data={(loans ?? []).slice((page - 1) * pageSize, page * pageSize)}
        getRowId={(l) => l.id}
        page={page}
        pageSize={pageSize}
        total={(loans ?? []).length}
        onPageChange={setPage}
        rowActions={(l) => [{ label: "View", onClick: () => router.push(`/dashboard/f/${familyId}/loans/${l.id}`) }]}
        isLoading={isLoading}
        isError={isError}
        onRetry={() => refetch()}
        emptyIcon={HandCoins}
        emptyTitle="No loans"
        emptyDescription="Add a loan to track its balance and payments."
        renderCard={(l) => (
          <Link href={`/dashboard/f/${familyId}/loans/${l.id}`} className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <p className="font-medium text-charcoal dark:text-dark-text">{l.lender || l.type}</p>
              <span className="font-semibold">{formatMoney(l.remaining)}</span>
            </div>
            <p className="text-xs text-muted-foreground">{memberName(l.memberId)} · EMI {l.emiAmount != null ? formatMoney(l.emiAmount) : "—"}</p>
          </Link>
        )}
      />

      <Dialog open={dialog !== null} onOpenChange={(o) => !o && setDialog(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Add loan</DialogTitle></DialogHeader>
          <LoanForm members={members ?? []} isSubmitting={createLoan.isPending} onCancel={() => setDialog(null)} onSubmit={handleCreate} />
        </DialogContent>
      </Dialog>
    </div>
  );
}
