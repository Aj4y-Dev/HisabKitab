"use client";

import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import ChartWrapper from "@/components/ui/chart-wrapper";
import EmptyState from "@/components/ui/empty-state";
import { LineChart } from "lucide-react";
import type { DashboardSummary } from "@/features/dashboard/hooks";
import { formatDateLabel } from "@/utils/format";

export default function SalesTrendCard({ summary }: { summary: DashboardSummary }) {
  const [days, setDays] = useState<7 | 30>(30);
  const trend = summary.salesTrend.slice(-days).map((d) => ({
    date: formatDateLabel(d.date).replace(/, \d{4}$/, ""),
    total: Math.round(d.total),
    previousTotal: Math.round(d.previousTotal),
  }));
  const hasData = trend.some((d) => d.total > 0 || d.previousTotal > 0);

  return (
    <Card className="lg:col-span-2">
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle>Sales trend</CardTitle>
        <div className="flex gap-1">
          <Button size="xs" variant={days === 7 ? "default" : "outline"} onClick={() => setDays(7)}>
            7d
          </Button>
          <Button size="xs" variant={days === 30 ? "default" : "outline"} onClick={() => setDays(30)}>
            30d
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        {hasData ? (
          <ChartWrapper
            data={trend}
            xKey="date"
            series={[
              { key: "total", label: "Sales", type: "bar" },
              { key: "previousTotal", label: "Previous period", type: "line" },
            ]}
            height={240}
          />
        ) : (
          <EmptyState icon={LineChart} title="No sales yet" description="Invoices you create will show up here." />
        )}
      </CardContent>
    </Card>
  );
}
