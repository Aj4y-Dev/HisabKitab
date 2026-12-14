import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { formatMoney } from "@/utils/format";
import type { Plan } from "@/api/manual-types";

export type BillingCycle = "monthly" | "yearly";
export type PlanAction = "upgrade" | "downgrade" | "renew";

const PLAN_ORDER: Record<string, number> = { free: 0, basic: 1, pro: 2, enterprise: 3 };

function planAction(current: string, target: string): PlanAction {
  if (target === current) return "renew";
  return (PLAN_ORDER[target] ?? 0) > (PLAN_ORDER[current] ?? 0) ? "upgrade" : "downgrade";
}

function Price({ plan, cycle }: { plan: Plan; cycle: BillingCycle }) {
  if (plan.priceMonthly < 0) {
    return <span className="text-2xl font-bold text-charcoal dark:text-dark-text">Custom</span>;
  }
  if (plan.priceMonthly === 0) {
    return (
      <span className="flex items-end gap-1.5">
        <span className="text-2xl font-bold tabular-nums text-charcoal dark:text-dark-text">Rs 0</span>
        <span className="pb-0.5 text-[11px] text-muted-foreground">forever</span>
      </span>
    );
  }
  const price = cycle === "yearly" ? Math.round(plan.priceYearly / 12) : plan.priceMonthly;
  return (
    <span className="flex items-end gap-1.5">
      <span className="text-2xl font-bold tabular-nums text-charcoal dark:text-dark-text">{formatMoney(price)}</span>
      <span className="pb-0.5 text-[11px] text-muted-foreground">/mo</span>
    </span>
  );
}

export default function PlanComparison({
  plans,
  cycle,
  onCycleChange,
  currentPlanType,
  onSelectPlan,
}: {
  plans: Plan[];
  cycle: BillingCycle;
  onCycleChange: (c: BillingCycle) => void;
  currentPlanType: string;
  onSelectPlan: (plan: Plan, action: PlanAction) => void;
}) {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex justify-center">
        <Select value={cycle} onValueChange={(v) => onCycleChange(v as BillingCycle)}>
          <SelectTrigger className="w-44">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="monthly">Monthly</SelectItem>
            <SelectItem value="yearly">Yearly (save up to 20%)</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {plans.map((plan) => {
          const isCurrent = plan.type === currentPlanType;
          const action = planAction(currentPlanType, plan.type);
          return (
            <div
              key={plan.id}
              className={`flex flex-col rounded-xl border p-5 ${
                isCurrent
                  ? "border-steel-blue bg-white shadow-sm dark:border-sky-accent dark:bg-dark-surface-2"
                  : plan.isPopular
                    ? "border-marigold-dark/50 bg-white shadow-sm dark:bg-dark-surface-2"
                    : "border-border bg-card dark:border-dark-border"
              }`}
            >
              <div className="flex items-center gap-2">
                <h3 className="font-semibold text-charcoal dark:text-dark-text">{plan.name}</h3>
                {isCurrent && (
                  <span className="rounded-full bg-steel-blue/10 px-1.5 py-0.5 text-[10px] font-semibold text-steel-blue dark:bg-sky-accent/15 dark:text-sky-accent">
                    Your plan
                  </span>
                )}
              </div>
              <div className="mt-2 border-t border-dashed border-border pt-2.5 dark:border-dark-border">
                <Price plan={plan} cycle={cycle} />
              </div>

              {isCurrent ? (
                <Button variant="outline" size="sm" className="mt-3" disabled>
                  Current plan
                </Button>
              ) : plan.priceMonthly < 0 ? (
                <Button variant="outline" size="sm" className="mt-3" asChild>
                  <a href="/contact">Contact Sales</a>
                </Button>
              ) : (
                <Button
                  size="sm"
                  variant={action === "downgrade" ? "outline" : "default"}
                  className="mt-3"
                  onClick={() => onSelectPlan(plan, action)}
                >
                  {action === "upgrade" ? "Upgrade" : action === "downgrade" ? "Downgrade" : "Renew"}
                </Button>
              )}

              <ul className="mt-4 flex flex-col gap-1.5">
                {plan.features.map((feature) => (
                  <li key={feature} className="flex items-start gap-2 text-xs leading-snug text-charcoal dark:text-dark-text">
                    <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-steel-blue dark:text-sky-accent" strokeWidth={2.5} />
                    <span>{feature}</span>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>
    </div>
  );
}
