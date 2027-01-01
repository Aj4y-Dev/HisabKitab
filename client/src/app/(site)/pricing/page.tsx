"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "motion/react";
import { Check, Loader2, Minus } from "lucide-react";
import { usePlans } from "@/features/pricing/hooks/use-plans";
import { useSubscriptionMeControllerMe } from "@/api/generated/subscription/subscription";
import { useAuth } from "@/lib/auth-context";
import { NotWiredBadge } from "@/components/dev/not-wired-badge";
import type { Plan, SubscriptionMe } from "@/api/manual-types";

type BillingCycle = "monthly" | "yearly";

function formatRs(amount: number) {
  return new Intl.NumberFormat("en-IN").format(amount);
}

/** Effective savings (%) of this plan's yearly price vs. 12x its monthly price. */
function yearlySavingsPercent(plan: Plan): number | null {
  if (plan.priceMonthly <= 0 || plan.priceYearly < 0) return null;
  const fullYear = plan.priceMonthly * 12;
  const pct = Math.round(((fullYear - plan.priceYearly) / fullYear) * 100);
  return pct > 0 ? pct : null;
}

function BillingToggle({
  cycle,
  onChange,
  savingsLabel,
}: {
  cycle: BillingCycle;
  onChange: (c: BillingCycle) => void;
  savingsLabel: string | null;
}) {
  const isYearly = cycle === "yearly";
  return (
    <div className="flex flex-col items-center gap-3">
      <div
        role="tablist"
        aria-label="Billing cycle"
        className="relative flex items-center rounded-full border border-border bg-pale-blue-grey p-1 dark:border-dark-border dark:bg-dark-surface-2"
      >
        <motion.span
          layout
          transition={{ type: "spring", stiffness: 400, damping: 32 }}
          className="absolute top-1 bottom-1 w-[104px] rounded-full bg-marigold"
          style={{ left: isYearly ? 108 : 4 }}
        />
        {(
          [
            ["monthly", "Monthly"],
            ["yearly", "Yearly"],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            role="tab"
            aria-selected={cycle === value}
            onClick={() => onChange(value)}
            className={`relative z-10 w-[104px] rounded-full py-2 text-sm font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-marigold ${
              cycle === value
                ? "text-charcoal"
                : "text-muted-text hover:text-charcoal dark:text-dark-muted dark:hover:text-dark-text"
            }`}
          >
            {label}
          </button>
        ))}
      </div>
      <AnimatePresence mode="wait">
        {isYearly && savingsLabel && (
          <motion.p
            key="savings"
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.2 }}
            className="text-xs font-semibold tracking-wide text-marigold-dark dark:text-marigold-light"
          >
            {savingsLabel}
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  );
}

function StampBadge() {
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute -top-3 -right-2 -rotate-[9deg] select-none"
    >
      <div className="rounded-sm border-[1.5px] border-marigold-dark bg-marigold px-2 py-0.5 text-charcoal shadow-sm">
        <span className="block text-[8px] font-semibold tracking-[0.08em] opacity-80">
          RECOMMENDED
        </span>
      </div>
    </div>
  );
}

function Price({ plan, cycle }: { plan: Plan; cycle: BillingCycle }) {
  if (plan.priceMonthly < 0) {
    return (
      <div className="flex h-[36px] items-end">
        <span className="text-2xl font-bold text-charcoal dark:text-dark-text">
          Custom
        </span>
      </div>
    );
  }
  if (plan.priceMonthly === 0) {
    return (
      <div className="flex h-[36px] items-end gap-1.5">
        <span className="text-2xl font-bold tabular-nums text-charcoal dark:text-dark-text">
          Rs 0
        </span>
        <span className="pb-0.5 text-[11px] text-muted-text dark:text-dark-muted">
          forever
        </span>
      </div>
    );
  }
  const price =
    cycle === "yearly" ? Math.round(plan.priceYearly / 12) : plan.priceMonthly;
  return (
    <div className="flex h-[36px] flex-col justify-end">
      <AnimatePresence mode="wait">
        <motion.div
          key={cycle}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.18 }}
          className="flex items-end gap-1.5"
        >
          <span className="text-2xl font-bold tabular-nums text-charcoal dark:text-dark-text">
            Rs {formatRs(price)}
          </span>
          <span className="pb-0.5 text-[11px] text-muted-text dark:text-dark-muted">
            {cycle === "yearly" ? "/mo, billed yearly" : "/mo"}
          </span>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

function PlanCTA({
  plan,
  cycle,
  isLoggedIn,
  isCurrentPlan,
}: {
  plan: Plan;
  cycle: BillingCycle;
  isLoggedIn: boolean;
  isCurrentPlan: boolean;
}) {
  const base =
    "mt-3 inline-flex items-center justify-center rounded-lg px-4 py-2 text-xs font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2";

  if (isCurrentPlan) {
    return (
      <span
        className={`${base} cursor-default border border-steel-blue text-steel-blue dark:border-sky-accent dark:text-sky-accent`}
      >
        Current plan
      </span>
    );
  }

  if (plan.priceMonthly < 0) {
    return (
      <Link
        href="/contact"
        className={`${base} border border-navy text-navy hover:bg-navy hover:text-white focus-visible:outline-navy dark:border-dark-border dark:text-dark-text dark:hover:bg-dark-surface-2`}
      >
        Contact Sales
      </Link>
    );
  }

  const style = plan.isPopular
    ? "bg-marigold text-charcoal hover:bg-marigold-dark focus-visible:outline-marigold-dark"
    : plan.type === "free"
      ? "border border-steel-blue text-steel-blue hover:bg-steel-blue hover:text-white focus-visible:outline-steel-blue dark:border-sky-accent dark:text-sky-accent dark:hover:bg-sky-accent dark:hover:text-dark-bg"
      : "bg-steel-blue text-white hover:bg-sky-accent focus-visible:outline-steel-blue";

  const query = `plan=${plan.slug}&cycle=${cycle}`;
  const href = isLoggedIn
    ? `/dashboard/settings/billing?${query}`
    : `/register?${query}`;
  const label = isLoggedIn
    ? "Switch plan"
    : plan.type === "free"
      ? "Start Free"
      : `Choose ${plan.name}`;

  return (
    <Link href={href} className={`${base} ${style}`}>
      {label}
    </Link>
  );
}

function PlanCard({
  plan,
  cycle,
  index,
  isLoggedIn,
  currentPlanType,
}: {
  plan: Plan;
  cycle: BillingCycle;
  index: number;
  isLoggedIn: boolean;
  currentPlanType: string | null;
}) {
  const isCurrentPlan = isLoggedIn && currentPlanType === plan.type;

  return (
    <motion.div
      initial={{ opacity: 0, y: 18 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-40px" }}
      transition={{
        duration: 0.45,
        delay: index * 0.06,
        ease: [0.22, 1, 0.36, 1],
      }}
      className={`relative flex h-full flex-col rounded-lg border p-3 ${
        isCurrentPlan
          ? "border-steel-blue bg-white shadow-md dark:border-sky-accent dark:bg-dark-surface-2"
          : plan.isPopular
            ? "border-marigold-dark/60 bg-white shadow-md dark:bg-dark-surface-2"
            : "border-border bg-pale-blue-grey dark:border-dark-border dark:bg-dark-surface"
      }`}
    >
      {plan.isPopular && !isCurrentPlan && <StampBadge />}

      <div>
        <div className="flex items-center gap-2">
          <h3 className="text-base font-bold text-charcoal dark:text-dark-text">
            {plan.name}
          </h3>
          {isCurrentPlan && (
            <span className="rounded-full bg-steel-blue/10 px-1.5 py-0.5 text-[10px] font-semibold text-steel-blue dark:bg-sky-accent/15 dark:text-sky-accent">
              Your plan
            </span>
          )}
        </div>
      </div>

      <div className="mt-2.5 border-t border-dashed border-border pt-2.5 dark:border-dark-border">
        <Price plan={plan} cycle={cycle} />
      </div>

      <PlanCTA
        plan={plan}
        cycle={cycle}
        isLoggedIn={isLoggedIn}
        isCurrentPlan={isCurrentPlan}
      />

      <ul className="mt-3 flex flex-col gap-1.5">
        {plan.features.map((feature) => (
          <li
            key={feature}
            className="flex items-start gap-2 text-xs leading-snug text-charcoal dark:text-dark-text"
          >
            <Check
              className="mt-0.5 h-3.5 w-3.5 shrink-0 text-steel-blue dark:text-sky-accent"
              strokeWidth={2.5}
            />
            <span>{feature}</span>
          </li>
        ))}
      </ul>
    </motion.div>
  );
}

function entitlementLabel(value: number): string {
  return value < 0 ? "Unlimited" : formatRs(value);
}

/** Feature comparison table built straight from each plan's entitlements. */
function ComparisonTable({ plans }: { plans: Plan[] }) {
  const rows: { label: string; key: keyof Plan["entitlements"] }[] = [
    { label: "Businesses", key: "maxBusinesses" },
    { label: "Staff per business", key: "maxStaffPerBusiness" },
    { label: "Products per business", key: "maxProductsPerBusiness" },
    { label: "Invoices per month", key: "maxInvoicesPerMonth" },
  ];

  return (
    <div className="mt-8 overflow-x-auto rounded-lg border border-border dark:border-dark-border">
      <table className="w-full min-w-[480px] border-collapse text-sm">
        <thead>
          <tr className="bg-pale-blue-grey dark:bg-dark-surface-2">
            <th className="px-4 py-2.5 text-left text-xs font-semibold uppercase tracking-wide text-muted-text dark:text-dark-muted">
              Entitlement
            </th>
            {plans.map((plan) => (
              <th
                key={plan.id}
                className="px-4 py-2.5 text-left text-xs font-semibold text-charcoal dark:text-dark-text"
              >
                {plan.name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr
              key={row.key}
              className={
                i % 2 === 0
                  ? ""
                  : "bg-pale-blue-grey/40 dark:bg-dark-surface/60"
              }
            >
              <td className="px-4 py-2.5 text-charcoal dark:text-dark-text">
                {row.label}
              </td>
              {plans.map((plan) => (
                <td
                  key={plan.id}
                  className="px-4 py-2.5 tabular-nums text-muted-text dark:text-dark-muted"
                >
                  {entitlementLabel(plan.entitlements[row.key])}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function PricingPage() {
  const [cycle, setCycle] = useState<BillingCycle>("monthly");
  const { accessToken } = useAuth();
  const isLoggedIn = !!accessToken;

  const { data: plans, isLoading, isError, refetch } = usePlans();
  const { data: subscription } = useSubscriptionMeControllerMe({
    query: { enabled: isLoggedIn },
  });
  const currentPlanType =
    (subscription as SubscriptionMe | undefined)?.plan?.type ?? null;

  const savingsLabel = useMemo(() => {
    if (!plans) return null;
    const best = Math.max(0, ...plans.map((p) => yearlySavingsPercent(p) ?? 0));
    return best > 0 ? `Save up to ${best}% with yearly billing` : null;
  }, [plans]);

  return (
    <section className="relative flex min-h-screen flex-col overflow-hidden bg-white px-6 py-12 dark:bg-dark-bg">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-[0.35] dark:opacity-[0.12]"
        style={{
          backgroundImage:
            "repeating-linear-gradient(to bottom, transparent, transparent 35px, var(--color-border) 35px, var(--color-border) 36px)",
        }}
      />

      <div className="relative mx-auto flex w-full max-w-6xl flex-col">
        <div className="text-center">
          <div className="flex items-center justify-center gap-2">
            <span className="text-[10px] font-semibold tracking-[0.2em] text-marigold-dark dark:text-marigold-light">
              मूल्य · PRICING
            </span>
            <NotWiredBadge gap="1. Public plans listing (GET /plans)" />
          </div>
          <h1 className="mt-1 text-xl font-bold text-charcoal dark:text-dark-text sm:text-2xl">
            Pricing as clear as your khata
          </h1>
          <p className="mx-auto mt-1 max-w-xl text-xs text-muted-text dark:text-dark-muted">
            No hidden entries. Pick a plan that fits your business today, and
            change it the day that stops being true.
          </p>
        </div>

        <div className="mt-6 flex justify-center">
          <BillingToggle
            cycle={cycle}
            onChange={setCycle}
            savingsLabel={savingsLabel}
          />
        </div>

        {isLoading && (
          <div
            role="status"
            className="mt-10 flex items-center justify-center gap-2 text-sm text-muted-text dark:text-dark-muted"
          >
            <Loader2 className="h-4 w-4 animate-spin" />
            Loading plans…
          </div>
        )}

        {isError && (
          <div
            role="alert"
            className="mt-10 text-center text-sm font-medium text-red-600 dark:text-red-400"
          >
            Couldn&apos;t load plans.{" "}
            <button
              type="button"
              onClick={() => refetch()}
              className="underline"
            >
              Try again
            </button>
          </div>
        )}

        {plans && plans.length === 0 && (
          <div className="mt-10 text-center text-sm text-muted-text dark:text-dark-muted">
            No plans are available right now.
          </div>
        )}

        {plans && plans.length > 0 && (
          <>
            <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {plans.map((plan, i) => (
                <PlanCard
                  key={plan.id}
                  plan={plan}
                  cycle={cycle}
                  index={i}
                  isLoggedIn={isLoggedIn}
                  currentPlanType={currentPlanType}
                />
              ))}
            </div>

            <ComparisonTable plans={plans} />
          </>
        )}

        <p className="mt-6 flex items-center justify-center gap-1.5 text-center text-[10px] text-muted-text dark:text-dark-muted">
          <Minus className="h-3 w-3" />
          Prices in Nepali Rupees. All plans include multi-user data isolation
          and daily backups.
        </p>
      </div>
    </section>
  );
}
