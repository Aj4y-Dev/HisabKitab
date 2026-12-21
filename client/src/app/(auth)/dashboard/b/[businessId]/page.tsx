"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { PlusCircle } from "lucide-react";
import PageHeader from "@/components/ui/page-header";
import { buttonVariants } from "@/components/ui/button";
import DateRangePicker, { DATE_RANGE_PRESET_BUILDERS } from "@/components/ui/date-range-picker";
import type { DateRange } from "@/components/ui/calendar";
import ErrorState from "@/components/ui/error-state";
import CardsSkeleton from "@/components/ui/skeleton-cards";
import { Skeleton } from "@/components/ui/skeleton";
import SuspendedGuard from "@/components/ui/suspended-guard";
import { useDashboardSummary, useSetupChecklist } from "@/features/dashboard/hooks";
import { usePageTitle } from "@/lib/use-page-title";
import { usePermissions } from "@/features/permissions/use-permissions";
import KpiRow, { KpiRowSkeleton } from "@/features/dashboard/components/kpi-row";
import SalesTrendCard from "@/features/dashboard/components/sales-trend-card";
import NeedsAttentionCard from "@/features/dashboard/components/needs-attention-card";
import RecentInvoicesCard from "@/features/dashboard/components/recent-invoices-card";
import TopProductsCard from "@/features/dashboard/components/top-products-card";
import QuickActionsStrip from "@/features/dashboard/components/quick-actions";
import SetupChecklist from "@/features/dashboard/components/setup-checklist";

const DASHBOARD_PRESETS = [
  DATE_RANGE_PRESET_BUILDERS.today(),
  DATE_RANGE_PRESET_BUILDERS.yesterday(),
  DATE_RANGE_PRESET_BUILDERS.thisWeek(),
  DATE_RANGE_PRESET_BUILDERS.thisMonth(),
  DATE_RANGE_PRESET_BUILDERS.thisFiscalYear(),
];

export default function BusinessOverviewPage() {
  usePageTitle("Overview");
  const { businessId } = useParams<{ businessId: string }>();
  const [range, setRange] = useState<DateRange>(() => DASHBOARD_PRESETS[0].getRange());

  const checklist = useSetupChecklist(businessId);
  const { can, isLoading: permissionsLoading } = usePermissions(businessId);
  const canViewReports = can("reports", "view");

  const { data: summary, isLoading, isError, refetch } = useDashboardSummary(businessId, {
    from: range.from?.toISOString(),
    to: range.to?.toISOString(),
  });

  const showChecklist = checklist.loaded && checklist.shouldShow;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Overview" description="Today's performance across this business.">
        <div className="flex flex-wrap items-center gap-3">
          <DateRangePicker
            value={range}
            onChange={(r) => r.from && r.to && setRange(r)}
            presets={DASHBOARD_PRESETS}
          />
          <SuspendedGuard>
            <Link
              href={`/dashboard/b/${businessId}/invoices/new`}
              className={buttonVariants()}
            >
              <PlusCircle size={16} />
              New sale
            </Link>
          </SuspendedGuard>
        </div>
      </PageHeader>

      {showChecklist ? (
        <SetupChecklist
          steps={checklist.steps}
          completedCount={checklist.completedCount}
          onDismiss={checklist.dismiss}
        />
      ) : isLoading || permissionsLoading || !checklist.loaded ? (
        <div className="flex flex-col gap-6">
          <KpiRowSkeleton />
          <div className="grid gap-4 lg:grid-cols-3">
            <Skeleton className="h-[320px] rounded-xl lg:col-span-2" />
            <Skeleton className="h-[320px] rounded-xl" />
          </div>
          <CardsSkeleton count={2} />
        </div>
      ) : isError || !summary ? (
        <ErrorState
          title="Couldn't load the dashboard"
          description="Something went wrong loading this business's overview."
          onRetry={() => refetch()}
        />
      ) : (
        <div className="flex flex-col gap-6">
          <KpiRow summary={summary} businessId={businessId} canViewReports={canViewReports} />

          <div className="grid gap-4 lg:grid-cols-3">
            {canViewReports ? (
              <SalesTrendCard summary={summary} />
            ) : (
              <div className="flex items-center justify-center rounded-xl border border-dashed border-border p-10 text-center text-sm text-muted-foreground dark:border-dark-border dark:text-dark-muted lg:col-span-2">
                Sales trends aren&apos;t included in your role. Ask an owner for access.
              </div>
            )}
            <NeedsAttentionCard summary={summary} businessId={businessId} />
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <RecentInvoicesCard summary={summary} businessId={businessId} />
            {canViewReports && <TopProductsCard summary={summary} businessId={businessId} />}
          </div>

          <QuickActionsStrip businessId={businessId} />
        </div>
      )}
    </div>
  );
}
