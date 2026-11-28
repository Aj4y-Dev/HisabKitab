import { Users } from "lucide-react";
import PageHeader from "@/components/ui/page-header";
import EmptyState from "@/components/ui/empty-state";

export default function TeamSettingsPage() {
  return (
    <div>
      <PageHeader
        title="Team & Roles"
        description="Invite staff and control what they can access."
      />
      <div className="mt-6 rounded-lg border border-border bg-card">
        <EmptyState
          icon={Users}
          title="Team management isn't set up yet"
          description="Invite teammates and assign roles once this feature is ready."
        />
      </div>
    </div>
  );
}
