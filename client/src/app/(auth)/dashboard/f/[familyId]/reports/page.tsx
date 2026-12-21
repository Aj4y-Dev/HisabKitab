"use client";

/**
 * Page pattern: tabbed report viewer, same shape as the business Reports
 * page — one tab per report, each a chart + table pulled from the same
 * aggregate response so every tab's numbers agree by construction. Range
 * presets slice the aggregate's fixed 12-month arrays client-side rather
 * than re-querying, since the mock endpoint always returns a year.
 */
import { useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { Printer, Download } from "lucide-react";
import PageHeader from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import ChartWrapper from "@/components/ui/chart-wrapper";
import FeatureLocked from "@/components/ui/feature-locked";
import { useSubscriptionMeControllerMe } from "@/api/generated/subscription/subscription";
import { useFamilyReportsSummary } from "@/features/family-reports/hooks";
import { publishApiError } from "@/lib/api-error-bus";
import { buildCsv, downloadCsv } from "@/utils/csv";
import { formatMoney } from "@/utils/format";
import { nepaliFiscalYearRange } from "@/utils/nepali-date";
import type { SubscriptionMe } from "@/api/manual-types";

type Tab = "monthly" | "income" | "expenses" | "budgets" | "debt";
type RangePreset = "last6" | "last12" | "fy";

const TAB_LABEL: Record<Tab, string> = {
  monthly: "Monthly summary",
  income: "Income by member",
  expenses: "Expenses by category",
  budgets: "Budget performance",
  debt: "Debt overview",
};

export default function FamilyReportsPage() {
  const { familyId } = useParams<{ familyId: string }>();
  const [tab, setTab] = useState<Tab>("monthly");
  const [rangePreset, setRangePreset] = useState<RangePreset>("last12");

  const { data: subscriptionData } = useSubscriptionMeControllerMe();
  const subscription = subscriptionData as unknown as SubscriptionMe | undefined;
  const reportsEnabled = subscription?.features.reports_enabled ?? false;
  const canExport = subscription?.features.export_enabled ?? false;

  const { data, isLoading } = useFamilyReportsSummary(familyId);

  const monthCount = rangePreset === "last6" ? 6 : rangePreset === "fy" ? Math.min(12, new Date().getMonth() + 4) : 12;
  const fyLabel = nepaliFiscalYearRange().label;

  const monthlySummary = useMemo(() => (data?.monthlySummary ?? []).slice(-monthCount), [data, monthCount]);

  function handleExport(filename: string, rows: Record<string, unknown>[]) {
    if (!canExport || rows.length === 0) {
      if (!canExport) publishApiError({ code: "FEATURE_NOT_IN_PLAN", feature: "CSV export", planExpired: false });
      return;
    }
    const columns = Object.keys(rows[0]).map((key) => ({ header: key, value: (row: Record<string, unknown>) => row[key] }));
    downloadCsv(filename, buildCsv(rows, columns));
  }

  if (!subscriptionData) return null;
  if (!reportsEnabled) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Reports" description="Monthly summaries, income, expenses, budgets, and debt." />
        <FeatureLocked feature="Family reports" planExpired={subscription?.status === "expired"} />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6 print:gap-3">
      <PageHeader title="Reports" description="Monthly summaries, income, expenses, budgets, and debt — all for the same range.">
        <div className="flex items-center gap-2">
          <Select value={rangePreset} onValueChange={(v) => setRangePreset(v as RangePreset)}>
            <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="last6">Last 6 months</SelectItem>
              <SelectItem value="last12">Last 12 months</SelectItem>
              <SelectItem value="fy">{fyLabel} so far</SelectItem>
            </SelectContent>
          </Select>
          <Button variant="outline" size="icon" onClick={() => window.print()} aria-label="Print"><Printer size={16} /></Button>
        </div>
      </PageHeader>

      <Tabs value={tab} onValueChange={(v) => setTab(v as Tab)}>
        <TabsList className="flex-wrap">
          {(Object.keys(TAB_LABEL) as Tab[]).map((t) => (
            <TabsTrigger key={t} value={t}>{TAB_LABEL[t]}</TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="monthly">
          <Card>
            <CardContent className="flex flex-col gap-4">
              <div className="flex items-center justify-end">
                <Button variant="outline" size="sm" onClick={() => handleExport("monthly-summary.csv", monthlySummary)}><Download size={14} />Export</Button>
              </div>
              {isLoading ? (
                <p className="py-8 text-center text-sm text-muted-foreground">Loading…</p>
              ) : monthlySummary.length === 0 ? (
                <p className="py-8 text-center text-sm text-muted-foreground">No data yet.</p>
              ) : (
                <>
                  <ChartWrapper
                    data={monthlySummary}
                    xKey="month"
                    series={[
                      { key: "income", label: "Income", type: "bar" },
                      { key: "expenses", label: "Expenses", type: "bar" },
                      { key: "savings", label: "Savings", type: "line" },
                    ]}
                    height={280}
                  />
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead><tr className="border-b border-border text-left text-xs text-muted-foreground dark:border-dark-border"><th className="py-2">Month</th><th>Income</th><th>Expenses</th><th>Savings</th></tr></thead>
                      <tbody>
                        {monthlySummary.map((m) => (
                          <tr key={m.month} className="border-b border-border last:border-0 dark:border-dark-border">
                            <td className="py-2">{m.month}</td>
                            <td>{formatMoney(m.income)}</td>
                            <td>{formatMoney(m.expenses)}</td>
                            <td className={m.savings < 0 ? "text-red-600 dark:text-red-400" : undefined}>{formatMoney(m.savings)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="income">
          <Card>
            <CardContent className="flex flex-col gap-4">
              <div className="flex items-center justify-end">
                <Button variant="outline" size="sm" onClick={() => handleExport("income-by-member.csv", (data?.incomeByMemberAndSource ?? []).map((m) => ({ member: m.memberName, total: m.hidden ? "Hidden" : m.total })))}><Download size={14} />Export</Button>
              </div>
              {(data?.incomeByMemberAndSource ?? []).map((m) => (
                <div key={m.memberId} className="border-b border-border pb-3 last:border-0 dark:border-dark-border">
                  <div className="mb-1.5 flex items-center justify-between text-sm">
                    <span className="font-medium text-charcoal dark:text-dark-text">{m.memberName}</span>
                    <span className="font-semibold">{m.hidden ? "Hidden by privacy settings" : formatMoney(m.total ?? 0)}</span>
                  </div>
                  {!m.hidden && m.bySource.length > 0 && (
                    <div className="flex flex-col gap-1 pl-2">
                      {m.bySource.map((s) => (
                        <div key={s.source} className="flex items-center justify-between text-xs text-muted-foreground">
                          <span>{s.source}</span>
                          <span>{formatMoney(s.total)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="expenses">
          <Card>
            <CardContent className="flex flex-col gap-4">
              <div className="flex items-center justify-end">
                <Button variant="outline" size="sm" onClick={() => handleExport("expenses-by-category.csv", data?.expensesByCategory ?? [])}><Download size={14} />Export</Button>
              </div>
              {data && data.expensesByCategory.length > 0 ? (
                <ChartWrapper
                  data={data.expensesByCategory}
                  xKey="category"
                  series={[
                    { key: "total", label: "This month", type: "bar" },
                    { key: "lastMonthTotal", label: "Last month", type: "bar" },
                  ]}
                  height={280}
                />
              ) : (
                <p className="py-8 text-center text-sm text-muted-foreground">No expenses yet.</p>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="budgets">
          <Card>
            <CardContent className="flex flex-col gap-4">
              {(data?.budgetPerformance ?? []).length === 0 ? (
                <p className="py-8 text-center text-sm text-muted-foreground">No budgets set.</p>
              ) : (
                (data?.budgetPerformance ?? []).map((b) => (
                  <div key={b.budgetId}>
                    <p className="mb-2 text-sm font-semibold text-charcoal dark:text-dark-text">{b.category} <span className="text-xs font-normal text-muted-foreground">limit {formatMoney(b.limitAmount)}</span></p>
                    <ChartWrapper
                      data={b.months.slice(-monthCount)}
                      xKey="month"
                      series={[
                        { key: "actual", label: "Actual", type: "bar" },
                        { key: "limit", label: "Limit", type: "line" },
                      ]}
                      height={200}
                    />
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="debt">
          <Card>
            <CardContent className="flex flex-col gap-4">
              <div className="grid grid-cols-2 gap-4">
                <div><p className="text-xs text-muted-foreground">Total remaining debt</p><p className="text-xl font-semibold">{formatMoney(data?.totalDebtRemaining ?? 0)}</p></div>
                <div><p className="text-xs text-muted-foreground">Monthly EMI total</p><p className="text-xl font-semibold">{formatMoney(data?.totalMonthlyEmi ?? 0)}</p></div>
              </div>
              {(data?.debtOverview ?? []).length === 0 ? (
                <p className="py-8 text-center text-sm text-muted-foreground">No loans.</p>
              ) : (
                (data?.debtOverview ?? []).map((l) => (
                  <div key={l.loanId}>
                    <p className="mb-2 text-sm font-semibold text-charcoal dark:text-dark-text">{l.lender}</p>
                    <ChartWrapper
                      data={l.remainingOverTime.slice(-monthCount)}
                      xKey="month"
                      series={[{ key: "remaining", label: "Remaining", type: "line" }]}
                      height={180}
                    />
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
