"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, Clock, Lock, Sparkles, TrendingDown, X } from "lucide-react";
import Link from "next/link";
import { useSubscriptionMeControllerMe } from "@/api/generated/subscription/subscription";
import { useBusinessControllerFindAll } from "@/api/generated/businesses/businesses";
import { useFamilyControllerFindAll } from "@/api/generated/families/families";
import { useWorkspace } from "@/lib/workspace-context";
import { publishApiError } from "@/lib/api-error-bus";
import { useSuspended } from "@/components/ui/global-error-effects";
import { usePlans } from "@/features/pricing/hooks/use-plans";
import {
  clearPendingUpgrade,
  getPendingUpgrade,
  type PendingUpgrade,
} from "@/lib/pending-upgrade";
import type { SubscriptionMe } from "@/api/manual-types";
import { daysUntil } from "@/utils/format";

type BannerKind =
  | "account-suspended"
  | "workspace-suspended"
  | "plan-expired"
  | "trial-ending"
  | "scheduled-downgrade"
  | "usage-high";

const USAGE_LABELS: Record<string, string> = {
  business: "businesses",
  family: "families",
  staff: "staff",
  product: "products",
  invoicesThisMonth: "invoices this month",
  storageMb: "storage",
};

const DISMISS_STORAGE_PREFIX = "hisabkitab-banner-dismissed-";
/** sessionStorage, not localStorage — "dismissible per session" per the Phase 8 spec: reopening the tab tomorrow should show it again if still true. */
function isDismissed(kind: BannerKind): boolean {
  if (typeof window === "undefined") return false;
  return window.sessionStorage.getItem(DISMISS_STORAGE_PREFIX + kind) === "1";
}
function dismiss(kind: BannerKind): void {
  if (typeof window === "undefined") return;
  window.sessionStorage.setItem(DISMISS_STORAGE_PREFIX + kind, "1");
}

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

/** The plan picked on the Pricing page before registering, offered once onboarding lands them in a workspace. Dismissable — never reappears once closed or acted on. Independent of the priority list below (a user-initiated prompt, not an account-state warning). */
function PendingUpgradeBanner() {
  const [pending, setPending] = useState<PendingUpgrade | null>(null);
  const { data: plans } = usePlans();

  useEffect(() => {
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
 * Account-state banners — Phase 8 spec: exactly one shown at a time, in
 * priority order (account suspended > workspace suspended > plan expired
 * (fell back to Free) > trial ends in <=3 days > scheduled downgrade >
 * usage at 90%+ of a limit), dismissible per session except the critical
 * account-suspended one. `useSuspended()` (global-error-effects.tsx)
 * already distinguishes ACCOUNT_SUSPENDED from WORKSPACE_SUSPENDED and
 * never lets the latter downgrade the former once set.
 */
export default function WorkspaceBanners() {
  const { activeWorkspace } = useWorkspace();
  const { data: subscriptionData } = useSubscriptionMeControllerMe();
  const { data: businesses } = useBusinessControllerFindAll();
  const { data: families } = useFamilyControllerFindAll();
  const { suspended, message: suspendedMessage, code: suspendedCode } = useSuspended();

  const [, forceRerender] = useState(0);
  function dismissAndRerender(kind: BannerKind) {
    dismiss(kind);
    forceRerender((n) => n + 1);
  }

  const subscription = subscriptionData as unknown as SubscriptionMe | undefined;

  let workspaceSuspendedMessage: string | null = null;
  if (activeWorkspace) {
    const workspace =
      activeWorkspace.type === "business"
        ? businesses?.find((b) => b.id === activeWorkspace.id)
        : families?.find((f) => f.id === activeWorkspace.id);
    if (workspace?.status === "SUSPENDED") {
      workspaceSuspendedMessage = `This ${activeWorkspace.type} is suspended. Contact support — most actions are disabled until it's restored.`;
    }
  }

  // Feeds the same suspended flag SuspendedGuard reads — proactively, not
  // only after some action's mutation happens to 403 with this code.
  useEffect(() => {
    if (workspaceSuspendedMessage) {
      publishApiError({ code: "WORKSPACE_SUSPENDED", message: workspaceSuspendedMessage });
    }
  }, [workspaceSuspendedMessage]);

  let candidate: {
    kind: BannerKind;
    critical: boolean;
    tone: "warning" | "danger" | "info";
    icon: typeof AlertTriangle;
    content: React.ReactNode;
  } | null = null;

  if (suspended && suspendedCode === "ACCOUNT_SUSPENDED") {
    candidate = {
      kind: "account-suspended",
      critical: true,
      tone: "danger",
      icon: Lock,
      content: suspendedMessage ?? "Your account is suspended. Contact support.",
    };
  } else if (workspaceSuspendedMessage) {
    candidate = {
      kind: "workspace-suspended",
      critical: false,
      tone: "danger",
      icon: Lock,
      content: workspaceSuspendedMessage,
    };
  } else if (subscription?.status === "expired") {
    candidate = {
      kind: "plan-expired",
      critical: false,
      tone: "danger",
      icon: AlertTriangle,
      content: (
        <>
          Your plan has expired and you&apos;re now limited to the Free plan.{" "}
          <Link href="/dashboard/settings/billing" className="underline">
            Renew or upgrade
          </Link>
          .
        </>
      ),
    };
  } else if (subscription?.status === "trial" && daysUntil(subscription.expiresAt) <= 3) {
    const daysLeft = Math.max(daysUntil(subscription.expiresAt), 0);
    candidate = {
      kind: "trial-ending",
      critical: false,
      tone: "warning",
      icon: Clock,
      content: (
        <>
          Your free trial ends in {daysLeft} day{daysLeft === 1 ? "" : "s"}.{" "}
          <Link href="/dashboard/settings/billing" className="underline">
            Upgrade now
          </Link>{" "}
          to keep your current limits.
        </>
      ),
    };
  } else if (subscription?.scheduledDowngrade) {
    const d = subscription.scheduledDowngrade;
    const effectiveLabel = new Date(d.effectiveAt).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
    candidate = {
      kind: "scheduled-downgrade",
      critical: false,
      tone: "info",
      icon: TrendingDown,
      content: (
        <>
          Changes to {d.planName} on {effectiveLabel}.{" "}
          <Link href="/dashboard/settings/billing" className="underline">
            Manage plan
          </Link>
        </>
      ),
    };
  } else if (subscription?.usage) {
    const atRisk = Object.entries(subscription.usage).find(
      ([, v]) => v.limit != null && v.limit > 0 && v.used / v.limit >= 0.9,
    );
    if (atRisk) {
      const [resource, v] = atRisk;
      const percent = Math.round((v.used / (v.limit as number)) * 100);
      candidate = {
        kind: "usage-high",
        critical: false,
        tone: "warning",
        icon: AlertTriangle,
        content: (
          <>
            You&apos;re at {percent}% of your plan&apos;s {USAGE_LABELS[resource] ?? resource} limit.{" "}
            <Link href="/dashboard/settings/billing" className="underline">
              Review usage
            </Link>
          </>
        ),
      };
    }
  }

  const showCandidate = candidate && (candidate.critical || !isDismissed(candidate.kind));

  return (
    <div className="flex flex-col gap-2 px-6 pt-4 empty:hidden empty:p-0">
      {showCandidate && candidate && (
        <Banner
          tone={candidate.tone}
          icon={candidate.icon}
          onDismiss={candidate.critical ? undefined : () => dismissAndRerender(candidate!.kind)}
        >
          {candidate.content}
        </Banner>
      )}
      <PendingUpgradeBanner key="pending-upgrade" />
    </div>
  );
}
