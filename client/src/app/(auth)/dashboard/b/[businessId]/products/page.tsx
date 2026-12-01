"use client";

import PlaceholderPage from "@/components/dashboard/placeholder-page";
import { useWorkspace } from "@/lib/workspace-context";

export default function ProductsPage() {
  const { activeWorkspace } = useWorkspace();
  return (
    <PlaceholderPage
      workspaceName={activeWorkspace?.name ?? "Business"}
      section="Products"
      description="Add, edit, and browse your product catalog with prices, categories, and stock levels."
      phase={4}
    />
  );
}
