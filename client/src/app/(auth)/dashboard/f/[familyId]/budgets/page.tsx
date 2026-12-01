"use client";

import PlaceholderPage from "@/components/dashboard/placeholder-page";
import { useWorkspace } from "@/lib/workspace-context";

export default function BudgetsPage() {
  const { activeWorkspace } = useWorkspace();
  return (
    <PlaceholderPage
      workspaceName={activeWorkspace?.name ?? "Family"}
      section="Budgets"
      description="Set monthly budgets per category and track spending against them."
      phase={7}
    />
  );
}
