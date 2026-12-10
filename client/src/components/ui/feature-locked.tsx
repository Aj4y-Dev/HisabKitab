"use client";

import Link from "next/link";
import { Lock } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "cn";

export interface FeatureLockedProps {
  feature: string;
  planExpired?: boolean;
  className?: string;
}

/** The inner content, shared by the full-page block below and FeatureLockedDialog. */
export function FeatureLockedContent({ feature, planExpired }: FeatureLockedProps) {
  return (
    <div className="flex flex-col items-center gap-2 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-pale-blue-grey dark:bg-dark-surface-2">
        <Lock size={20} className="text-steel-blue dark:text-sky-accent" />
      </div>
      <p className="text-sm font-semibold text-charcoal dark:text-dark-text">
        {planExpired ? "Your plan has expired" : "This feature isn't in your plan"}
      </p>
      <p className="max-w-xs text-xs text-muted-foreground dark:text-dark-muted">
        {planExpired
          ? "Renew or upgrade your plan to unlock this again."
          : `"${feature}" is available on a higher plan.`}
      </p>
      <Link
        href="/dashboard/settings/billing"
        className={cn(buttonVariants({ size: "sm" }), "mt-2")}
      >
        View plans
      </Link>
    </div>
  );
}

/**
 * Full-page/panel swap for a FEATURE_NOT_IN_PLAN error — render this in
 * place of a page's content when its own query errors with that code.
 */
export default function FeatureLocked({
  feature,
  planExpired,
  className,
}: FeatureLockedProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border py-16 dark:border-dark-border",
        className,
      )}
    >
      <FeatureLockedContent feature={feature} planExpired={planExpired} />
    </div>
  );
}
