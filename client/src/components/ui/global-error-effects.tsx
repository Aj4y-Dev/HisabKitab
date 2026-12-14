"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { subscribeApiErrors, type ApiErrorEvent } from "@/lib/api-error-bus";
import UpgradeDialog from "@/components/ui/upgrade-dialog";
import FeatureLockedDialog from "@/components/ui/feature-locked-dialog";

type PlanLimitEvent = Extract<ApiErrorEvent, { code: "PLAN_LIMIT_REACHED" }>;
type FeatureLockEvent = Extract<ApiErrorEvent, { code: "FEATURE_NOT_IN_PLAN" }>;

interface SuspendedState {
  suspended: boolean;
  message: string | null;
  /** Which of the two triggered this — ACCOUNT_SUSPENDED is the more severe, account-wide condition; WORKSPACE_SUSPENDED is scoped to one business/family. */
  code: "ACCOUNT_SUSPENDED" | "WORKSPACE_SUSPENDED" | null;
}

const SuspendedContext = createContext<SuspendedState>({
  suspended: false,
  message: null,
  code: null,
});

/** Read by SuspendedGuard to disable any action app-wide the instant any query returns ACCOUNT_SUSPENDED/WORKSPACE_SUSPENDED. */
export function useSuspended() {
  return useContext(SuspendedContext);
}

/**
 * Mounted once (see query-provider.tsx). Subscribes to the error bus every
 * generated hook's errors get published to, and turns PLAN_LIMIT_REACHED /
 * FEATURE_NOT_IN_PLAN into a dialog, and ACCOUNT_SUSPENDED/WORKSPACE_SUSPENDED
 * into the `suspended` flag SuspendedGuard reads — no page needs to wire any
 * of this itself.
 */
export default function GlobalErrorEffects({
  children,
}: {
  children: React.ReactNode;
}) {
  const [upgradePayload, setUpgradePayload] = useState<PlanLimitEvent | null>(
    null,
  );
  const [featureLockedPayload, setFeatureLockedPayload] =
    useState<FeatureLockEvent | null>(null);
  const [suspended, setSuspended] = useState<SuspendedState>({
    suspended: false,
    message: null,
    code: null,
  });

  useEffect(() => {
    return subscribeApiErrors((event) => {
      if (event.code === "PLAN_LIMIT_REACHED") setUpgradePayload(event);
      else if (event.code === "FEATURE_NOT_IN_PLAN") setFeatureLockedPayload(event);
      else {
        // ACCOUNT_SUSPENDED is the more severe, account-wide condition —
        // once set, a later WORKSPACE_SUSPENDED event (a different query
        // resolving after this one) must not downgrade the banner/guard
        // back to the less severe, workspace-scoped message.
        setSuspended((prev) =>
          prev.code === "ACCOUNT_SUSPENDED" && event.code === "WORKSPACE_SUSPENDED"
            ? prev
            : { suspended: true, message: event.message, code: event.code },
        );
      }
    });
  }, []);

  return (
    <SuspendedContext.Provider value={suspended}>
      {children}
      <UpgradeDialog
        open={!!upgradePayload}
        onOpenChange={(open) => !open && setUpgradePayload(null)}
        resource={upgradePayload?.resource ?? ""}
        limit={upgradePayload?.limit ?? 0}
        used={upgradePayload?.used ?? 0}
        planExpired={upgradePayload?.planExpired ?? false}
      />
      <FeatureLockedDialog
        open={!!featureLockedPayload}
        onOpenChange={(open) => !open && setFeatureLockedPayload(null)}
        feature={featureLockedPayload?.feature ?? ""}
        planExpired={featureLockedPayload?.planExpired ?? false}
      />
    </SuspendedContext.Provider>
  );
}
