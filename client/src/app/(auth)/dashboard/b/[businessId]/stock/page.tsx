"use client";

import PlaceholderPage from "@/components/dashboard/placeholder-page";
import { useWorkspace } from "@/lib/workspace-context";

export default function StockPage() {
  const { activeWorkspace } = useWorkspace();
  return (
    <PlaceholderPage
      workspaceName={activeWorkspace?.name ?? "Business"}
      section="Stock"
      description="Track stock levels, adjustments, and low-stock alerts across your products."
      phase={4}
    />
  );
}
