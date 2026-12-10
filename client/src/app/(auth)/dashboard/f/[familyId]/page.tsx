"use client";

import { useParams } from "next/navigation";
import Link from "next/link";
import { Users, Wallet2, Landmark, Target, ArrowRight } from "lucide-react";
import PageHeader from "@/components/ui/page-header";
import StatCard from "@/components/ui/stat-card";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import EmptyState from "@/components/ui/empty-state";
import { useFamilyMembersControllerFindAll } from "@/api/generated/family-members/family-members";
import { useBillControllerFindAll } from "@/api/generated/bills/bills";
import { useSavingsGoalControllerFindAll } from "@/api/generated/savings-goals/savings-goals";
import { formatMoney } from "@/utils/format";

export default function FamilyOverviewPage() {
  const { familyId } = useParams<{ familyId: string }>();

  const { data: members } = useFamilyMembersControllerFindAll(familyId);
  const { data: bills } = useBillControllerFindAll(familyId);
  const { data: goals } = useSavingsGoalControllerFindAll(familyId);

  const upcomingBills = (bills ?? [])
    .filter((b) => b.status === "PENDING" || b.status === "OVERDUE")
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
    .slice(0, 5);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Overview"
        description="A snapshot of this family's finances."
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Members" value={String(members?.length ?? 0)} icon={Users} tone="blue" />
        <StatCard
          label="Upcoming/Overdue Bills"
          value={String(upcomingBills.length)}
          icon={Landmark}
          tone={upcomingBills.some((b) => b.status === "OVERDUE") ? "red" : "marigold"}
          alert={upcomingBills.some((b) => b.status === "OVERDUE")}
        />
        <StatCard label="Savings Goals" value={String(goals?.length ?? 0)} icon={Target} tone="green" />
        <StatCard label="This Month" value="—" icon={Wallet2} tone="blue" />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex items-center justify-between">
            <CardTitle>Upcoming Bills</CardTitle>
            <Link
              href={`/dashboard/f/${familyId}/bills`}
              className="flex items-center gap-1 text-xs font-medium text-steel-blue hover:text-sky-accent dark:text-sky-accent"
            >
              View all <ArrowRight size={12} />
            </Link>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            {upcomingBills.length === 0 ? (
              <EmptyState icon={Landmark} title="No bills due" />
            ) : (
              upcomingBills.map((bill) => (
                <div key={bill.id} className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-charcoal dark:text-dark-text">
                      {bill.name}
                    </p>
                    <p className="text-xs text-muted-foreground dark:text-dark-muted">
                      Due {bill.dueDate}
                    </p>
                  </div>
                  <span className="text-sm font-semibold text-charcoal dark:text-dark-text">
                    {formatMoney(bill.amount)}
                  </span>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex items-center justify-between">
            <CardTitle>Savings Goals</CardTitle>
            <Link
              href={`/dashboard/f/${familyId}/savings-goals`}
              className="flex items-center gap-1 text-xs font-medium text-steel-blue hover:text-sky-accent dark:text-sky-accent"
            >
              View all <ArrowRight size={12} />
            </Link>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            {!goals || goals.length === 0 ? (
              <EmptyState icon={Target} title="No savings goals yet" />
            ) : (
              goals.slice(0, 5).map((goal) => {
                const pct = goal.targetAmount
                  ? Math.min(100, Math.round((goal.currentBalance / goal.targetAmount) * 100))
                  : 0;
                return (
                  <div key={goal.id}>
                    <div className="flex items-center justify-between text-sm">
                      <span className="font-medium text-charcoal dark:text-dark-text">
                        {goal.name}
                      </span>
                      <span className="text-muted-foreground dark:text-dark-muted">{pct}%</span>
                    </div>
                    <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-pale-blue-grey dark:bg-dark-surface-2">
                      <div
                        className="h-full rounded-full bg-steel-blue dark:bg-sky-accent"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
