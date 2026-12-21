"use client";

import { Users, UserPlus, Activity, Percent, Wallet, TrendingUp, AlertTriangle, Database, ServerCog } from "lucide-react";
import PageHeader from "@/components/ui/page-header";
import { usePageTitle } from "@/lib/use-page-title";
import StatCard from "@/components/ui/stat-card";
import ChartWrapper from "@/components/ui/chart-wrapper";
import CardsSkeleton from "@/components/ui/skeleton-cards";
import ErrorState from "@/components/ui/error-state";
import NoViewAccess from "@/components/ui/no-view-access";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import Timestamp from "@/components/admin/timestamp";
import { useAdminPermissions } from "@/features/admin-permissions/use-admin-permissions";
import { useAdminDashboardStats, useAdminSystemHealth } from "@/features/admin-dashboard/hooks";
import { formatMoney } from "@/utils/format";

export default function AdminDashboardPage() {
  usePageTitle("Dashboard");
  const { can } = useAdminPermissions();
  const canView = can("dashboard", "read");

  const { data: stats, isLoading, isError, refetch } = useAdminDashboardStats();
  const { data: health } = useAdminSystemHealth();

  if (!canView) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Dashboard" description="Platform overview." />
        <NoViewAccess resource="the dashboard" />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Dashboard" description="Platform-wide signups, revenue, and system health." />

      {isLoading ? (
        <CardsSkeleton count={8} />
      ) : isError || !stats ? (
        <ErrorState onRetry={() => refetch()} />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard icon={Users} label="Total accounts" value={stats.totalAccounts.toLocaleString()} tone="blue" />
            <StatCard icon={UserPlus} label="Signups (30d)" value={stats.signupsLast30Days.toLocaleString()} tone="green" />
            <StatCard icon={Activity} label="Active accounts (7d)" value={stats.activeAccounts7d.toLocaleString()} tone="blue" />
            <StatCard icon={Percent} label="Trial → paid conversion" value={`${stats.trialToPaidConversionPercent}%`} tone="marigold" />
            <StatCard icon={Wallet} label="MRR" value={formatMoney(stats.mrr)} tone="green" />
            <StatCard icon={TrendingUp} label="Revenue (30d)" value={formatMoney(stats.revenueLast30Days)} tone="green" />
            <StatCard icon={Activity} label="Active trials" value={stats.activeTrials.toLocaleString()} tone="blue" />
            <StatCard
              icon={AlertTriangle}
              label="Failed/expired payments (30d)"
              value={stats.failedOrExpiredPaymentsLast30Days.toLocaleString()}
              tone={stats.failedOrExpiredPaymentsLast30Days > 0 ? "red" : "green"}
              alert={stats.failedOrExpiredPaymentsLast30Days > 0}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader><CardTitle>Signups per day</CardTitle></CardHeader>
              <CardContent>
                <ChartWrapper data={stats.signupsPerDay} xKey="date" series={[{ key: "count", label: "Signups", type: "bar" }]} height={240} />
              </CardContent>
            </Card>
            <Card>
              <CardHeader><CardTitle>Revenue per day</CardTitle></CardHeader>
              <CardContent>
                <ChartWrapper data={stats.revenuePerDay} xKey="date" series={[{ key: "amount", label: "Revenue (NPR)" }]} height={240} />
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader><CardTitle>Accounts per plan</CardTitle></CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {stats.accountsPerPlan.map((p) => (
                  <div key={p.planName} className="rounded-lg border border-border p-3 text-center dark:border-dark-border">
                    <p className="text-lg font-semibold text-charcoal dark:text-dark-text">{p.count}</p>
                    <p className="text-xs text-muted-foreground dark:text-dark-muted">{p.planName}</p>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader><CardTitle>Recent signups</CardTitle></CardHeader>
              <CardContent className="flex flex-col gap-3">
                {stats.recentSignups.length === 0 ? (
                  <p className="text-sm text-muted-foreground dark:text-dark-muted">No signups yet.</p>
                ) : (
                  stats.recentSignups.map((s) => (
                    <div key={s.id} className="flex items-center justify-between gap-3 text-sm">
                      <div className="min-w-0">
                        <p className="truncate font-medium text-charcoal dark:text-dark-text">{s.fullName}</p>
                        <p className="truncate text-xs text-muted-foreground dark:text-dark-muted">{s.email}</p>
                      </div>
                      <Timestamp iso={s.createdAt} />
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader><CardTitle>Recent failed payments</CardTitle></CardHeader>
              <CardContent className="flex flex-col gap-3">
                {stats.recentFailedPayments.length === 0 ? (
                  <p className="text-sm text-muted-foreground dark:text-dark-muted">No failed or expired payments recently.</p>
                ) : (
                  stats.recentFailedPayments.map((p) => (
                    <div key={p.id} className="flex items-center justify-between gap-3 text-sm">
                      <div className="min-w-0">
                        <p className="truncate font-medium text-charcoal dark:text-dark-text">{p.accountEmail}</p>
                        <p className="text-xs text-muted-foreground dark:text-dark-muted">{p.orderId} · {p.gateway}</p>
                      </div>
                      <span className="shrink-0 font-semibold text-red-500 dark:text-red-400">{formatMoney(p.amount)}</span>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>

          {health && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <ServerCog size={16} />
                  System health
                </CardTitle>
              </CardHeader>
              <CardContent className="flex flex-wrap items-center gap-6">
                <div className="flex items-center gap-2">
                  <Database size={16} className={health.databaseOk ? "text-emerald-600 dark:text-emerald-400" : "text-red-500 dark:text-red-400"} />
                  <span className="text-sm text-charcoal dark:text-dark-text">{health.databaseOk ? "Database OK" : "Database issue"}</span>
                </div>
                <div className="flex items-center gap-2">
                  <AlertTriangle size={16} className={health.failedAuditWrites > 0 ? "text-red-500 dark:text-red-400" : "text-muted-foreground"} />
                  <span className="text-sm text-charcoal dark:text-dark-text">{health.failedAuditWrites} failed audit writes</span>
                </div>
                <div className="text-sm text-muted-foreground dark:text-dark-muted">
                  {Object.keys(health.lastSuccessfulRunByJob).length} scheduled jobs reporting in — see System (Phase 4) for details.
                </div>
              </CardContent>
            </Card>
          )}
        </>
      )}
    </div>
  );
}
