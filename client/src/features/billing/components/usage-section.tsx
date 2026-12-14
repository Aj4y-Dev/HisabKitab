import { Check, Lock } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import type { FeatureKey, SubscriptionMe } from "@/api/manual-types";

const USAGE_ROWS: { key: string; label: string }[] = [
  { key: "business", label: "Businesses" },
  { key: "family", label: "Families" },
  { key: "staff", label: "Staff per business" },
  { key: "product", label: "Products" },
  { key: "invoicesThisMonth", label: "Invoices this month" },
  { key: "storageMb", label: "Storage" },
];

const FEATURE_LABELS: { key: FeatureKey; label: string }[] = [
  { key: "reports_enabled", label: "Advanced reports & export" },
  { key: "export_enabled", label: "CSV export" },
  { key: "family_module_enabled", label: "Family workspace" },
];

function formatUsageValue(key: string, value: number): string {
  if (key === "storageMb") return value >= 1000 ? `${(value / 1000).toFixed(1)} GB` : `${value} MB`;
  return value.toLocaleString("en-IN");
}

function barColor(percent: number): string {
  if (percent >= 100) return "bg-red-500";
  if (percent >= 80) return "bg-marigold";
  return "bg-emerald-500";
}

export default function UsageSection({ subscription }: { subscription: SubscriptionMe }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Usage vs. limits</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {USAGE_ROWS.map(({ key, label }) => {
          const entry = subscription.usage[key];
          if (!entry) return null;
          const unlimited = entry.limit == null;
          const percent = unlimited ? 0 : Math.min(100, Math.round((entry.used / Math.max(1, entry.limit!)) * 100));
          return (
            <div key={key}>
              <div className="mb-1 flex items-center justify-between text-xs">
                <span className="font-medium text-charcoal dark:text-dark-text">{label}</span>
                <span className="text-muted-foreground">
                  {formatUsageValue(key, entry.used)} / {unlimited ? "Unlimited" : formatUsageValue(key, entry.limit!)}
                </span>
              </div>
              {!unlimited && <Progress value={percent} indicatorClassName={barColor(percent)} />}
            </div>
          );
        })}

        <div className="mt-2 border-t border-border pt-4 dark:border-dark-border">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Features</p>
          <ul className="flex flex-col gap-1.5">
            {FEATURE_LABELS.map(({ key, label }) => {
              const enabled = subscription.features[key];
              return (
                <li key={key} className="flex items-center gap-2 text-sm">
                  {enabled ? (
                    <Check size={15} className="shrink-0 text-emerald-500" />
                  ) : (
                    <Lock size={15} className="shrink-0 text-muted-foreground" />
                  )}
                  <span className={enabled ? "text-charcoal dark:text-dark-text" : "text-muted-foreground line-through"}>{label}</span>
                </li>
              );
            })}
          </ul>
        </div>
      </CardContent>
    </Card>
  );
}
