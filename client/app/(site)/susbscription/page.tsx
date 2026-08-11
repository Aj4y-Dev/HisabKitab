"use client";

/**
 * HisabKitab — Pricing / Subscription section
 *
 * Built on the existing design system in globals.css:
 * navy / steel-blue / sky-accent for structure and primary actions,
 * marigold for anything that should draw the eye — which is exactly
 * what .badge-due already uses it for, so the Pro plan's "stamp" badge
 * and its CTA reuse that same meaning: this is the one that matters.
 *
 * No extra fonts are loaded — inherits the system-ui stack from body.
 */

import { useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { Check, Minus } from "lucide-react";

// Mirrors the backend enums exactly — values are load-bearing, do not rename.
export enum PlanType {
  FREE = "free",
  BASIC = "basic",
  PRO = "pro",
  ENTERPRISE = "enterprise",
}

export enum BillingCycle {
  MONTHLY = "monthly",
  YEARLY = "yearly",
}

type Plan = {
  type: PlanType;
  name: string;
  tagline: string;
  monthly: number | null; // null => custom / contact sales
  yearlyPerMonth: number | null; // effective per-month price when billed yearly
  includesFrom?: string; // "Everything in X, plus:"
  features: string[];
  cta: string;
  highlighted?: boolean;
};

const PLANS: Plan[] = [
  {
    type: PlanType.FREE,
    name: "Free",
    tagline: "For trying HisabKitab out",
    monthly: 0,
    yearlyPerMonth: 0,
    features: [
      "1 business, 1 user",
      "Up to 30 products",
      "20 invoices a month",
      "Basic khata (credit ledger)",
      "Basic inventory tracking",
      "Basic sales reports",
    ],
    cta: "Start Free",
  },
  {
    type: PlanType.BASIC,
    name: "Basic",
    tagline: "For a single shop finding its rhythm",
    monthly: 999,
    yearlyPerMonth: 799,
    includesFrom: "Free",
    features: [
      "Up to 500 products",
      "300 invoices a month",
      "Up to 3 staff users",
      "Full POS & billing",
      "Supplier management",
      "Expense tracking",
      "Standard reports",
    ],
    cta: "Choose Basic",
  },
  {
    type: PlanType.PRO,
    name: "Pro",
    tagline: "For businesses ready to scale up",
    monthly: 2499,
    yearlyPerMonth: 1999,
    includesFrom: "Basic",
    features: [
      "Unlimited products",
      "Unlimited invoices",
      "Up to 15 staff users",
      "Advanced inventory (stock alerts, batches)",
      "Advanced analytics & reports",
      "SMS & email reminders",
      "Priority support",
    ],
    cta: "Upgrade to Pro",
    highlighted: true,
  },
  {
    type: PlanType.ENTERPRISE,
    name: "Enterprise",
    tagline: "For multi-branch operations",
    monthly: null,
    yearlyPerMonth: null,
    includesFrom: "Pro",
    features: [
      "Multiple branches",
      "Custom user limits",
      "Advanced role management",
      "Custom integrations & API access",
      "Dedicated account manager",
      "Custom onboarding",
      "SLA-backed support",
    ],
    cta: "Contact Sales",
  },
];

const YEARLY_SAVINGS_LABEL = "Save up to 20% with yearly billing";

function formatRs(amount: number) {
  return new Intl.NumberFormat("en-IN").format(amount);
}

function BillingToggle({
  cycle,
  onChange,
}: {
  cycle: BillingCycle;
  onChange: (c: BillingCycle) => void;
}) {
  const isYearly = cycle === BillingCycle.YEARLY;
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
          style={{ left: isYearly ? 104 : 4 }}
        />
        {(
          [
            [BillingCycle.MONTHLY, "Monthly"],
            [BillingCycle.YEARLY, "Yearly"],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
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
        {isYearly && (
          <motion.p
            key="savings"
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.2 }}
            className="text-xs font-semibold tracking-wide text-marigold-dark dark:text-marigold-light"
          >
            {YEARLY_SAVINGS_LABEL}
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
        <span className="block text-[9px] font-bold tracking-[0.12em]">
          सिफारिस
        </span>
        <span className="block text-[8px] font-semibold tracking-[0.08em] opacity-80">
          RECOMMENDED
        </span>
      </div>
    </div>
  );
}

function Price({ plan, cycle }: { plan: Plan; cycle: BillingCycle }) {
  if (plan.monthly === null) {
    return (
      <div className="flex h-[36px] items-end">
        <span className="text-2xl font-bold text-charcoal dark:text-dark-text">
          Custom
        </span>
      </div>
    );
  }
  if (plan.monthly === 0) {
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
    cycle === BillingCycle.YEARLY ? plan.yearlyPerMonth! : plan.monthly;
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
            /mo
          </span>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

function PlanCTA({ plan, cycle }: { plan: Plan; cycle: BillingCycle }) {
  const base =
    "mt-3 inline-flex items-center justify-center rounded-lg px-4 py-2 text-xs font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2";

  const style = plan.highlighted
    ? "bg-marigold text-charcoal hover:bg-marigold-dark focus-visible:outline-marigold-dark"
    : plan.type === PlanType.FREE
      ? "border border-steel-blue text-steel-blue hover:bg-steel-blue hover:text-white focus-visible:outline-steel-blue dark:border-sky-accent dark:text-sky-accent dark:hover:bg-sky-accent dark:hover:text-dark-bg"
      : plan.type === PlanType.ENTERPRISE
        ? "border border-navy text-navy hover:bg-navy hover:text-white focus-visible:outline-navy dark:border-dark-border dark:text-dark-text dark:hover:bg-dark-surface-2"
        : "bg-steel-blue text-white hover:bg-sky-accent focus-visible:outline-steel-blue";

  return (
    <a
      href={`/signup?plan=${plan.type}&billing=${cycle}`}
      className={`${base} ${style}`}
    >
      {plan.cta}
    </a>
  );
}

function PlanCard({
  plan,
  cycle,
  index,
}: {
  plan: Plan;
  cycle: BillingCycle;
  index: number;
}) {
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
        plan.highlighted
          ? "border-marigold-dark/60 bg-white shadow-md dark:bg-dark-surface-2"
          : "border-border bg-pale-blue-grey dark:border-dark-border dark:bg-dark-surface"
      }`}
    >
      {plan.highlighted && <StampBadge />}

      <div>
        <h3 className="text-base font-bold text-charcoal dark:text-dark-text">
          {plan.name}
        </h3>
        <p className="mt-0.5 text-xs text-muted-text dark:text-dark-muted">
          {plan.tagline}
        </p>
      </div>

      <div className="mt-2.5 border-t border-dashed border-border pt-2.5 dark:border-dark-border">
        <Price plan={plan} cycle={cycle} />
      </div>

      <PlanCTA plan={plan} cycle={cycle} />

      <ul className="mt-3 flex flex-col gap-1.5">
        {plan.includesFrom && (
          <li className="pb-0.5 text-[11px] font-semibold tracking-wide text-muted-text dark:text-dark-muted">
            Everything in {plan.includesFrom}, plus:
          </li>
        )}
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

export default function PricingSection() {
  const [cycle, setCycle] = useState<BillingCycle>(BillingCycle.MONTHLY);

  return (
    // Assumes the page wraps <Navbar /> and this section in a
    // `flex h-screen flex-col` container, with the navbar left at its
    // natural (shrink-0) height — this section fills whatever remains,
    // so navbar + section together are exactly 100vh with no page scroll.
    <section className="relative flex min-h-0 flex-1 flex-col overflow-hidden bg-white px-6 py-3 dark:bg-dark-bg">
      {/* ambient ledger-paper ruling, matching the khata concept without fighting the palette */}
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
          <span className="text-[10px] font-semibold tracking-[0.2em] text-marigold-dark dark:text-marigold-light">
            मूल्य · PRICING
          </span>
          <h2 className="mt-1 text-xl font-bold text-charcoal dark:text-dark-text sm:text-2xl">
            Pricing as clear as your khata
          </h2>
          <p className="mx-auto mt-1 max-w-xl text-xs text-muted-text dark:text-dark-muted">
            No hidden entries. Pick a plan that fits your business today, and
            change it the day that stops being true.
          </p>
        </div>

        <div className="mt-3 flex justify-center">
          <BillingToggle cycle={cycle} onChange={setCycle} />
        </div>

        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {PLANS.map((plan, i) => (
            <PlanCard key={plan.type} plan={plan} cycle={cycle} index={i} />
          ))}
        </div>

        <p className="mt-2.5 flex items-center justify-center gap-1.5 text-center text-[10px] text-muted-text dark:text-dark-muted">
          <Minus className="h-3 w-3" />
          Prices in Nepali Rupees. All plans include multi-user data isolation
          and daily backups.
        </p>
      </div>
    </section>
  );
}
