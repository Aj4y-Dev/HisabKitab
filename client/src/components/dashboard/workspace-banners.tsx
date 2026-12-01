"use client";

import { AlertTriangle, Clock, Lock } from "lucide-react";
import Link from "next/link";
import { useSubscriptionMeControllerMe } from "@/api/generated/subscription/subscription";
import { useBusinessControllerFindAll } from "@/api/generated/businesses/businesses";
import { useFamilyControllerFindAll } from "@/api/generated/families/families";
import { useWorkspace } from "@/lib/workspace-context";
import type { SubscriptionMe } from "@/api/manual-types";
import { daysUntil } from "@/utils/format";

function Banner({
  tone,
  icon: Icon,
  children,
}: {
  tone: "warning" | "danger";
  icon: typeof AlertTriangle;
  children: React.ReactNode;
}) {
  const toneClasses =
    tone === "danger"
      ? "bg-red-50 text-red-800 border-red-200 dark:bg-red-500/10 dark:text-red-300 dark:border-red-500/30"
      : "bg-marigold-light/40 text-warning border-marigold/40 dark:bg-marigold/10 dark:text-marigold dark:border-marigold/30";
  return (
    <div
      className={`flex items-center gap-2.5 rounded-lg border px-4 py-2.5 text-sm font-medium ${toneClasses}`}
      role="status"
    >
      <Icon size={16} className="shrink-0" />
      <span>{children}</span>
    </div>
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

  if (activeWorkspace) {
    const workspace =
      activeWorkspace.type === "business"
        ? businesses?.find((b) => b.id === activeWorkspace.id)
        : families?.find((f) => f.id === activeWorkspace.id);

    if (workspace?.status === "SUSPENDED") {
      banners.push(
        <Banner key="suspended" tone="danger" icon={Lock}>
          {`This ${activeWorkspace.type} is suspended. Contact support — most actions are disabled until it's restored.`}
        </Banner>,
      );
    }
  }

  if (banners.length === 0) return null;
  return <div className="flex flex-col gap-2 px-6 pt-4">{banners}</div>;
}
