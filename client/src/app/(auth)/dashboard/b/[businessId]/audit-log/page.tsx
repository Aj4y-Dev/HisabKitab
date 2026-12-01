"use client";

import PlaceholderPage from "@/components/dashboard/placeholder-page";
import { useWorkspace } from "@/lib/workspace-context";

export default function AuditLogPage() {
  const { activeWorkspace } = useWorkspace();
  return (
    <PlaceholderPage
      workspaceName={activeWorkspace?.name ?? "Business"}
      section="Audit Log"
      description="A searchable history of every change made in this business."
      phase={6}
    />
  );
}
