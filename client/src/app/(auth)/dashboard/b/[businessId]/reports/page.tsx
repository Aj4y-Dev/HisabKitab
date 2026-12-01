"use client";

import PlaceholderPage from "@/components/dashboard/placeholder-page";
import { useWorkspace } from "@/lib/workspace-context";

export default function BusinessReportsPage() {
  const { activeWorkspace } = useWorkspace();
  return (
    <PlaceholderPage
      workspaceName={activeWorkspace?.name ?? "Business"}
      section="Reports"
      description="Sales, stock, and expense reports with date-range filters and export."
      phase={6}
    />
  );
}
