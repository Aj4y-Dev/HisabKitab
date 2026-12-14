"use client";

/** Page pattern: comparison grid + action dialog — the same shape as the public Pricing page, reused in the dashboard with checkout/downgrade dialogs instead of register links. */
import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import PageHeader from "@/components/ui/page-header";
import { useSubscriptionMeControllerMe } from "@/api/generated/subscription/subscription";
import { usePlans } from "@/features/pricing/hooks/use-plans";
import PlanComparison, { type BillingCycle, type PlanAction } from "@/features/billing/components/plan-comparison";
import CheckoutDialog from "@/features/billing/components/checkout-dialog";
import DowngradeDialog from "@/features/billing/components/downgrade-dialog";
import type { Plan, SubscriptionMe } from "@/api/manual-types";

function ChangePlanContent() {
  const searchParams = useSearchParams();
  const [cycle, setCycle] = useState<BillingCycle>(searchParams.get("cycle") === "yearly" ? "yearly" : "monthly");
  const [checkoutTarget, setCheckoutTarget] = useState<Plan | null>(null);
  const [downgradeTarget, setDowngradeTarget] = useState<Plan | null>(null);

  const { data: plans, isLoading: plansLoading } = usePlans();
  const { data: subscriptionData, isLoading: subLoading } = useSubscriptionMeControllerMe();
  const subscription = subscriptionData as unknown as SubscriptionMe | undefined;

  function handleSelect(plan: Plan, action: PlanAction) {
    if (action === "downgrade") setDowngradeTarget(plan);
    else setCheckoutTarget(plan);
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link href="/dashboard/settings/billing" className="mb-2 flex items-center gap-1 text-sm text-muted-foreground hover:text-steel-blue dark:hover:text-sky-accent">
          <ArrowLeft size={14} /> Back to billing
        </Link>
        <PageHeader title="Change plan" description="Compare plans and switch whenever your needs change." />
      </div>

      {plansLoading || subLoading || !plans || !subscription ? (
        <div className="h-96 animate-pulse rounded-xl bg-muted" />
      ) : (
        <PlanComparison
          plans={plans}
          cycle={cycle}
          onCycleChange={setCycle}
          currentPlanType={subscription.plan.type}
          onSelectPlan={handleSelect}
        />
      )}

      {checkoutTarget && <CheckoutDialog plan={checkoutTarget} cycle={cycle} onClose={() => setCheckoutTarget(null)} />}
      {downgradeTarget && subscription && (
        <DowngradeDialog plan={downgradeTarget} cycle={cycle} subscription={subscription} onClose={() => setDowngradeTarget(null)} />
      )}
    </div>
  );
}

export default function ChangePlanPage() {
  return (
    <Suspense fallback={<div className="h-96 animate-pulse rounded-xl bg-muted" />}>
      <ChangePlanContent />
    </Suspense>
  );
}
