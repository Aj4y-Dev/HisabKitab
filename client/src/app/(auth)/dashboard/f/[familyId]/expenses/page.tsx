"use client";

import PlaceholderPage from "@/components/dashboard/placeholder-page";
import { useWorkspace } from "@/lib/workspace-context";

export default function FamilyExpensesPage() {
  const { activeWorkspace } = useWorkspace();
  return (
    <PlaceholderPage
      workspaceName={activeWorkspace?.name ?? "Family"}
      section="Expenses"
      description="Record and categorize household expenses, split equally between selected members."
      phase={7}
    />
  );
}
