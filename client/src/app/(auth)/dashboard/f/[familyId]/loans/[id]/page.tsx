"use client";

/**
 * Page pattern: detail-with-ledger, same shape as the business Supplier
 * detail page — a progress header (paid vs principal) plus a payment
 * history list below, with the primary action (record a payment)
 * surfaced right in the header.
 */
import { useState } from "react";
import { useParams } from "next/navigation";
import { ArrowLeft, HandCoins, PartyPopper } from "lucide-react";
import Link from "next/link";
import PageHeader from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import StatusBadge from "@/components/ui/status-badge";
import EmptyState from "@/components/ui/empty-state";
import DetailSkeleton from "@/components/ui/skeleton-detail";
import { useToast } from "@/components/ui/toast";
import { useFamilyLoan, useRecordLoanPayment, useInvalidateFamilyLoans } from "@/features/family-loans/hooks";
import { useFamilyMembers } from "@/features/family-members/hooks";
import RecordPaymentDialog from "@/features/family-loans/components/record-payment-dialog";
import { EXPENSE_PAYMENT_METHOD_LABELS } from "@/features/family/constants";
import { formatMoney } from "@/utils/format";

export default function LoanDetailPage() {
  const { familyId, id } = useParams<{ familyId: string; id: string }>();
  const { toast } = useToast();
  const { data: loan, isLoading } = useFamilyLoan(familyId, id);
  const { data: members } = useFamilyMembers(familyId);
  const recordPayment = useRecordLoanPayment(familyId);
  const invalidate = useInvalidateFamilyLoans(familyId);
  const [payOpen, setPayOpen] = useState(false);

  function memberName(memberId: string | null) {
    if (!memberId) return "—";
    return members?.find((m) => m.id === memberId)?.name ?? "Unknown";
  }

  async function handleRecordPayment(data: Parameters<typeof recordPayment.mutateAsync>[0]["data"]) {
    const result = await recordPayment.mutateAsync({ id, data });
    invalidate();
    toast({
      title: result.remaining === 0 ? "Loan paid off!" : "Payment recorded",
      description: result.remaining === 0 ? "This loan is now fully paid." : result.dueDate ? `Next due ${new Date(result.dueDate).toLocaleDateString("en-US", { day: "numeric", month: "short", year: "numeric" })}.` : undefined,
      variant: "success",
    });
    setPayOpen(false);
  }

  if (isLoading || !loan) {
    return <DetailSkeleton />;
  }

  const paid = loan.principal - loan.remaining;
  const percent = loan.principal > 0 ? Math.min(100, Math.round((paid / loan.principal) * 100)) : 0;
  const isClosed = loan.status === "CLOSED";

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link href={`/dashboard/f/${familyId}/loans`} className="mb-2 flex items-center gap-1 text-sm text-muted-foreground hover:text-steel-blue dark:hover:text-sky-accent">
          <ArrowLeft size={14} /> Back to loans
        </Link>
        <PageHeader title={loan.lender || loan.type} description={loan.type}>
          {!isClosed && <Button onClick={() => setPayOpen(true)}><HandCoins size={16} />Record payment</Button>}
        </PageHeader>
      </div>

      {isClosed && (
        <div className="flex items-center gap-2 rounded-xl border border-dashed border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-400">
          <PartyPopper size={16} />
          This loan is fully paid off.
        </div>
      )}

      <Card>
        <CardContent className="flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-muted-foreground">Borrower</p>
              <p className="font-medium text-charcoal dark:text-dark-text">{memberName(loan.memberId)}</p>
            </div>
            <StatusBadge
              label={isClosed ? "Closed" : loan.status === "DEFAULTED" ? "Defaulted" : "Active"}
              className={isClosed ? "bg-muted text-muted-foreground" : loan.status === "DEFAULTED" ? "bg-red-50 text-red-600 dark:bg-red-500/15 dark:text-red-400" : "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400"}
            />
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between text-sm">
              <span className="font-medium text-charcoal dark:text-dark-text">{formatMoney(paid)} paid</span>
              <span className="text-muted-foreground">of {formatMoney(loan.principal)}</span>
            </div>
            <Progress value={percent} indicatorClassName="bg-emerald-500" />
          </div>

          <div className="grid grid-cols-3 gap-4 border-t border-border pt-4 text-sm dark:border-dark-border">
            <div><p className="text-xs text-muted-foreground">Remaining</p><p className="font-semibold">{formatMoney(loan.remaining)}</p></div>
            <div><p className="text-xs text-muted-foreground">Interest rate</p><p className="font-semibold">{loan.interestRate != null ? `${loan.interestRate}%` : "—"}</p></div>
            <div><p className="text-xs text-muted-foreground">EMI</p><p className="font-semibold">{loan.emiAmount != null ? formatMoney(loan.emiAmount) : "—"}</p></div>
          </div>
          {!isClosed && loan.dueDate && (
            <p className="text-sm text-muted-foreground">Next due {new Date(loan.dueDate).toLocaleDateString("en-US", { day: "numeric", month: "short", year: "numeric" })}</p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardContent className="flex flex-col gap-3">
          <p className="text-sm font-semibold text-charcoal dark:text-dark-text">Payment history</p>
          {loan.payments.length === 0 ? (
            <EmptyState icon={HandCoins} title="No payments yet" />
          ) : (
            loan.payments.map((p) => (
              <div key={p.id} className="flex items-center justify-between border-b border-border py-2 text-sm last:border-0 dark:border-dark-border">
                <div>
                  <p className="font-medium text-charcoal dark:text-dark-text">{formatMoney(p.amount)}</p>
                  <p className="text-xs text-muted-foreground">{new Date(p.date).toLocaleDateString("en-US", { day: "numeric", month: "short", year: "numeric" })} · {EXPENSE_PAYMENT_METHOD_LABELS[p.method] ?? p.method}</p>
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      <RecordPaymentDialog
        open={payOpen}
        defaultAmount={loan.emiAmount ?? loan.remaining}
        members={members ?? []}
        isSubmitting={recordPayment.isPending}
        onClose={() => setPayOpen(false)}
        onSubmit={handleRecordPayment}
      />
    </div>
  );
}
