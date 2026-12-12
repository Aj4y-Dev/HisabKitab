"use client";

import { useParams } from "next/navigation";
import { useFamilyControllerFindOne } from "@/api/generated/families/families";
import { useSubscriptionMeControllerMe } from "@/api/generated/subscription/subscription";
import { useSyncActiveWorkspace } from "@/lib/workspace-context";
import { isNotFoundError } from "@/utils/errors";
import WorkspaceNotFound from "@/components/dashboard/workspace-not-found";
import ErrorState from "@/components/ui/error-state";
import PageHeader from "@/components/ui/page-header";
import FeatureLocked from "@/components/ui/feature-locked";
import type { SubscriptionMe } from "@/api/manual-types";

export default function FamilyWorkspaceLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { familyId } = useParams<{ familyId: string }>();
  const { data: family, isError, error, refetch } = useFamilyControllerFindOne(familyId);
  const notFound = isError && isNotFoundError(error);

  const { data: subscriptionData } = useSubscriptionMeControllerMe();
  const subscription = subscriptionData as unknown as SubscriptionMe | undefined;

  // Only sync once the family is confirmed to actually exist — see the
  // matching comment in the business layout for why.
  useSyncActiveWorkspace(
    { type: "family", id: familyId, name: family?.name ?? "Family" },
    Boolean(family),
  );

  if (notFound) return <WorkspaceNotFound type="family" />;
  // A non-404 failure is transient, not a dead workspace — see the
  // matching comment in the business layout for why this can't just be
  // folded into the `!family` null-render below.
  if (isError) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center px-6">
        <ErrorState title="Couldn't load this family" description="Something went wrong. Try again." onRetry={() => refetch()} />
      </div>
    );
  }
  // Don't render children until the family is confirmed to exist — see
  // the matching comment in the business layout for why.
  if (!family) return null;

  // Whole module gated by family_module_enabled (Phase 7 spec) — checked
  // once here rather than per-page, so every family route (sidebar links
  // included, since they still navigate here) lands on the same locked
  // state. Wait for subscriptionData to load before deciding, same
  // "don't flash a gate before data arrives" rule as the business Reports
  // page.
  if (subscriptionData && !subscription?.features.family_module_enabled) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title={family.name} description="Family finance workspace." />
        <FeatureLocked feature="Family workspace" planExpired={subscription?.status === "expired"} />
      </div>
    );
  }

  return <>{children}</>;
}
