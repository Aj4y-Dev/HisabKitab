"use client";

import PlaceholderPage from "@/components/dashboard/placeholder-page";
import { useWorkspace } from "@/lib/workspace-context";

export default function CategoriesPage() {
  const { activeWorkspace } = useWorkspace();
  return (
    <PlaceholderPage
      workspaceName={activeWorkspace?.name ?? "Business"}
      section="Categories"
      description="Organize products into categories for faster browsing and reporting."
      phase={4}
    />
  );
}
