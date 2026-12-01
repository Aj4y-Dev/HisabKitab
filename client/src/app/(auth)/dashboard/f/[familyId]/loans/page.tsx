"use client";

import PlaceholderPage from "@/components/dashboard/placeholder-page";
import { useWorkspace } from "@/lib/workspace-context";

export default function LoansPage() {
  const { activeWorkspace } = useWorkspace();
  return (
    <PlaceholderPage
      workspaceName={activeWorkspace?.name ?? "Family"}
      section="Loans"
      description="Track loans given or taken, with repayment schedules."
      phase={7}
    />
  );
}
