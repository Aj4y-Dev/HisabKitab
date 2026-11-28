import { CreditCard } from "lucide-react";
import PageHeader from "@/components/ui/page-header";
import EmptyState from "@/components/ui/empty-state";

export default function BillingSettingsPage() {
  return (
    <div>
      <PageHeader
        title="Billing & Plan"
        description="Manage your subscription and payment details."
      />
      <div className="mt-6 rounded-lg border border-border bg-card">
        <EmptyState
          icon={CreditCard}
          title="Billing isn't set up yet"
          description="Plan management and invoices will appear here once billing is connected."
        />
      </div>
    </div>
  );
}
