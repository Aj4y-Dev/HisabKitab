"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { CreditCard, Sparkles } from "lucide-react";
import PageHeader from "@/components/ui/page-header";
import EmptyState from "@/components/ui/empty-state";
import { usePlans } from "@/features/pricing/hooks/use-plans";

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
        You picked the {plan?.name ?? planSlug} plan, billed {cycle}. Checkout
        isn&apos;t connected yet — this is where it&apos;ll pick up once it
        is.
      </span>
    </div>
  );
}

export default function BillingSettingsPage() {
  return (
    <div>
      <PageHeader
        title="Billing & Plan"
        description="Manage your subscription and payment details."
      />
      <Suspense fallback={null}>
        <SelectedPlanNotice />
      </Suspense>
      <div className="mt-6 rounded-lg border border-border bg-card">
        <EmptyState
          icon={CreditCard}
          title="Billing isn't set up yet"
          description="Plan management and invoices will appear here once billing is connected."
        />
      </div>
    </div>
  );
}
