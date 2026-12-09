"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, Clock, Lock, Sparkles, X } from "lucide-react";
import Link from "next/link";
import { useSubscriptionMeControllerMe } from "@/api/generated/subscription/subscription";
import { useBusinessControllerFindAll } from "@/api/generated/businesses/businesses";
import { useFamilyControllerFindAll } from "@/api/generated/families/families";
import { useWorkspace } from "@/lib/workspace-context";
import { publishApiError } from "@/lib/api-error-bus";
import { usePlans } from "@/features/pricing/hooks/use-plans";
import {
  clearPendingUpgrade,
  getPendingUpgrade,
  type PendingUpgrade,
} from "@/lib/pending-upgrade";
import type { SubscriptionMe } from "@/api/manual-types";
import { daysUntil } from "@/utils/format";

function Banner({
  tone,
  icon: Icon,
  onDismiss,
  children,
}: {
  tone: "warning" | "danger" | "info";
  icon: typeof AlertTriangle;
  onDismiss?: () => void;
  children: React.ReactNode;
}) {
  const toneClasses =
    tone === "danger"
      ? "bg-red-50 text-red-800 border-red-200 dark:bg-red-500/10 dark:text-red-300 dark:border-red-500/30"
      : tone === "info"
        ? "bg-pale-blue-grey text-steel-blue border-steel-blue/30 dark:bg-dark-surface-2 dark:text-sky-accent dark:border-sky-accent/30"
        : "bg-marigold-light/40 text-warning border-marigold/40 dark:bg-marigold/10 dark:text-marigold dark:border-marigold/30";
  return (
    <div
      className={`flex items-center gap-2.5 rounded-lg border px-4 py-2.5 text-sm font-medium ${toneClasses}`}
      role="status"
    >
      <Icon size={16} className="shrink-0" />
      <span className="flex-1">{children}</span>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss"
          className="shrink-0 rounded p-0.5 opacity-70 transition-opacity hover:opacity-100"
        >
          <X size={14} />
        </button>
      )}
    </div>
  );
}

/** The plan picked on the Pricing page before registering, offered once onboarding lands them in a workspace. Dismissable — never reappears once closed or acted on. */
function PendingUpgradeBanner() {
  const [pending, setPending] = useState<PendingUpgrade | null>(null);
  const { data: plans } = usePlans();

  useEffect(() => {
    // Reading localStorage must happen post-mount (SSR has no access to it).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPending(getPendingUpgrade());
  }, []);

  if (!pending) return null;
  const plan = plans?.find((p) => p.slug === pending.planSlug);
  const planName = plan?.name ?? pending.planSlug;

  return (
    <Banner
      tone="info"
      icon={Sparkles}
      onDismiss={() => {
        clearPendingUpgrade();
        setPending(null);
      }}
    >
      Continue to upgrade to {planName}?{" "}
      <Link
        href={`/dashboard/settings/billing?plan=${pending.planSlug}&cycle=${pending.cycle}`}
        onClick={clearPendingUpgrade}
        className="underline"
      >
        Continue
      </Link>
    </Banner>
  );
}

/**
 * Trial-ending / plan-expired banners (account-level, from
 * GET /subscription/me) plus a suspended-workspace banner for whichever
 * business/family is currently active. Renders nothing when there's
 * nothing to say — most of the time, for most accounts.
 */
export default function WorkspaceBanners() {
  const { activeWorkspace } = useWorkspace();
  const { data: subscriptionData } = useSubscriptionMeControllerMe();
  const { data: businesses } = useBusinessControllerFindAll();
  const { data: families } = useFamilyControllerFindAll();

  const subscription = subscriptionData as unknown as SubscriptionMe | undefined;
  const banners: React.ReactNode[] = [];

  if (subscription) {
    const daysLeft = daysUntil(subscription.expiresAt);

    if (subscription.status === "trial" && daysLeft <= 7) {
      banners.push(
        <Banner key="trial" tone="warning" icon={Clock}>
          Your free trial ends in {Math.max(daysLeft, 0)} day
          {daysLeft === 1 ? "" : "s"}.{" "}
          <Link href="/dashboard/settings/billing" className="underline">
            Upgrade now
          </Link>{" "}
          to keep your current limits.
        </Banner>,
      );
    } else if (subscription.status === "expired") {
      banners.push(
        <Banner key="expired" tone="danger" icon={AlertTriangle}>
          Your plan has expired and you&apos;re now limited to the Free plan.{" "}
          <Link href="/dashboard/settings/billing" className="underline">
            Renew or upgrade
          </Link>
          .
        </Banner>,
      );
    }
  }

  let workspaceSuspendedMessage: string | null = null;
  if (activeWorkspace) {
    const workspace =
      activeWorkspace.type === "business"
        ? businesses?.find((b) => b.id === activeWorkspace.id)
        : families?.find((f) => f.id === activeWorkspace.id);

    if (workspace?.status === "SUSPENDED") {
      workspaceSuspendedMessage = `This ${activeWorkspace.type} is suspended. Contact support — most actions are disabled until it's restored.`;
      banners.push(
        <Banner key="suspended" tone="danger" icon={Lock}>
          {workspaceSuspendedMessage}
        </Banner>,
      );
    }
  }

  // Feeds the same suspended flag SuspendedGuard reads — proactively, not
  // only after some action's mutation happens to 403 with this code.
  useEffect(() => {
    if (workspaceSuspendedMessage) {
      publishApiError({
        code: "WORKSPACE_SUSPENDED",
        message: workspaceSuspendedMessage,
      });
    }
  }, [workspaceSuspendedMessage]);

  return (
    <div className="flex flex-col gap-2 px-6 pt-4 empty:hidden empty:p-0">
      {banners}
      <PendingUpgradeBanner key="pending-upgrade" />
    </div>
  );
}
