import Link from "next/link";
import { ArrowRight, CalendarClock, RotateCw, TrendingDown } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import StatusBadge from "@/components/ui/status-badge";
import { Progress } from "@/components/ui/progress";
import { formatMoney } from "@/utils/format";
import { adToBs } from "@/utils/nepali-date";
import type { Plan, SubscriptionMe } from "@/api/manual-types";

const STATUS_BADGE: Record<SubscriptionMe["status"], { label: string; className: string }> = {
  trial: { label: "Trial", className: "bg-pale-blue-grey text-steel-blue dark:bg-dark-surface-2 dark:text-sky-accent" },
  active: { label: "Active", className: "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400" },
  expired: { label: "Expired", className: "bg-red-50 text-red-600 dark:bg-red-500/15 dark:text-red-400" },
  cancelled: { label: "Cancelled", className: "bg-muted text-muted-foreground" },
};

function formatDatePair(iso: string): string {
  const ad = new Date(iso).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
  const bs = adToBs(new Date(iso)).format("YYYY MMMM D");
  return `${ad} (${bs} BS)`;
}

export default function CurrentPlanCard({
  subscription,
  plan,
}: {
  subscription: SubscriptionMe;
  plan: Plan | undefined;
}) {
  const price = plan
    ? plan.priceMonthly < 0
      ? "Custom pricing"
      : subscription.billingCycle === "yearly"
        ? `${formatMoney(Math.round(plan.priceYearly / 12))} / month, billed yearly`
        : `${formatMoney(plan.priceMonthly)} / month`
    : null;

  const now = new Date().getTime();
  const startMs = new Date(subscription.startsAt).getTime();
  const endMs = new Date(subscription.expiresAt).getTime();
  const trialDaysLeft = subscription.status === "trial" ? Math.max(0, Math.ceil((endMs - now) / 86_400_000)) : null;
  const trialTotalDays = subscription.status === "trial" ? Math.max(1, Math.round((endMs - startMs) / 86_400_000)) : null;
  const trialPercentLeft = trialDaysLeft != null && trialTotalDays ? Math.round((trialDaysLeft / trialTotalDays) * 100) : null;

  const badge = STATUS_BADGE[subscription.status];
  const canRenew = subscription.status === "expired" || subscription.status === "cancelled";

  return (
    <Card>
      <CardContent className="flex flex-col gap-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-semibold text-charcoal dark:text-dark-text">{subscription.plan.name}</h2>
              <StatusBadge label={badge.label} className={badge.className} />
            </div>
            <p className="mt-1 text-sm text-muted-foreground capitalize">
              {subscription.billingCycle} billing{price ? ` · ${price}` : ""}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {canRenew && (
              <Button variant="outline" size="sm" asChild>
                <Link href="/dashboard/settings/billing/change-plan?renew=1">
                  <RotateCw size={14} />
                  Renew
                </Link>
              </Button>
            )}
            <Button size="sm" asChild>
              <Link href="/dashboard/settings/billing/change-plan">
                Change plan
                <ArrowRight size={14} />
              </Link>
            </Button>
          </div>
        </div>

        {subscription.status === "trial" && trialDaysLeft != null && (
          <div>
            <div className="mb-1 flex items-center justify-between text-xs">
              <span className="font-medium text-charcoal dark:text-dark-text">Trial days left</span>
              <span className="text-muted-foreground">{trialDaysLeft} day{trialDaysLeft === 1 ? "" : "s"}</span>
            </div>
            <Progress value={trialPercentLeft ?? 0} />
          </div>
        )}

        <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
          <CalendarClock size={14} className="shrink-0" />
          {subscription.status === "expired" ? "Expired on" : "Renews on"} {formatDatePair(subscription.expiresAt)}
        </div>

        {subscription.scheduledDowngrade && (
          <div className="flex items-center gap-2 rounded-lg border border-steel-blue/30 bg-pale-blue-grey px-3 py-2 text-sm text-steel-blue dark:border-sky-accent/30 dark:bg-dark-surface-2 dark:text-sky-accent">
            <TrendingDown size={15} className="shrink-0" />
            Changes to {subscription.scheduledDowngrade.planName} on{" "}
            {new Date(subscription.scheduledDowngrade.effectiveAt).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })}.
          </div>
        )}
      </CardContent>
    </Card>
  );
}
