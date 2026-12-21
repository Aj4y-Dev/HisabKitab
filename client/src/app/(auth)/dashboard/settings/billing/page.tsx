"use client";

/**
 * Page pattern: account summary + record list — a single-card "current
 * state" header (plan, status, usage, features) above a plain paginated
 * table (payment history), same shape as a business Reports summary page
 * but for the account's own subscription instead of a workspace's data.
 */
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { Sparkles } from "lucide-react";
import PageHeader from "@/components/ui/page-header";
import { usePageTitle } from "@/lib/use-page-title";
import { useSubscriptionMeControllerMe } from "@/api/generated/subscription/subscription";
import { usePlans } from "@/features/pricing/hooks/use-plans";
import CurrentPlanCard from "@/features/billing/components/current-plan-card";
import UsageSection from "@/features/billing/components/usage-section";
import PaymentHistory from "@/features/billing/components/payment-history";
import type { SubscriptionMe } from "@/api/manual-types";

function SelectedPlanNotice() {
  const searchParams = useSearchParams();
  const planSlug = searchParams.get("plan");
  const cycle = searchParams.get("cycle") === "yearly" ? "yearly" : "monthly";
  const { data: plans } = usePlans();

  if (!planSlug) return null;
  const plan = plans?.find((p) => p.slug === planSlug);

  return (
    <div className="mb-6 flex items-center gap-2.5 rounded-lg border border-steel-blue/30 bg-pale-blue-grey px-4 py-2.5 text-sm font-medium text-steel-blue dark:border-sky-accent/30 dark:bg-dark-surface-2 dark:text-sky-accent">
      <Sparkles size={16} className="shrink-0" />
      <span>
        Continue upgrading to {plan?.name ?? planSlug}, billed {cycle}?{" "}
        <a href={`/dashboard/settings/billing/change-plan?plan=${planSlug}&cycle=${cycle}`} className="underline">
          Continue to checkout
        </a>
      </span>
    </div>
  );
}

export default function BillingSettingsPage() {
  usePageTitle("Billing & Plan");
  const { data: subscriptionData, isLoading } = useSubscriptionMeControllerMe();
  const { data: plans } = usePlans();
  const subscription = subscriptionData as unknown as SubscriptionMe | undefined;
  const plan = plans?.find((p) => p.type === subscription?.plan.type);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Billing & Plan" description="Manage your subscription, usage, and payment history." />
      <Suspense fallback={null}>
        <SelectedPlanNotice />
      </Suspense>

      {isLoading || !subscription ? (
        <div className="flex flex-col gap-4">
          <div className="h-32 animate-pulse rounded-xl bg-muted" />
          <div className="h-64 animate-pulse rounded-xl bg-muted" />
        </div>
      ) : (
        <>
          <CurrentPlanCard subscription={subscription} plan={plan} />
          <UsageSection subscription={subscription} />
          <PaymentHistory />
        </>
      )}
    </div>
  );
}
