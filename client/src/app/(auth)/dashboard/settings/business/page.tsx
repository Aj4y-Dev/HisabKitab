"use client";

import { useState, type FormEvent } from "react";
import PageHeader from "@/components/ui/page-header";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/components/ui/toast";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { AlertCircle } from "lucide-react";
import SettingsSection from "@/features/settings/components/SettingsSection";
import SettingsRow from "@/features/settings/components/SettingsRow";
import UnsavedChangesBar from "@/features/settings/components/UnsavedChangesBar";
import AvatarUpload from "@/features/settings/components/AvatarUpload";
import { useUnsavedChanges } from "@/features/settings/hooks/useUnsavedChanges";
import { updateBusiness } from "@/features/settings/services/businessService";
import { MOCK_BUSINESS } from "@/features/settings/data";
import { BUSINESS_TYPES, CURRENCIES } from "@/features/settings/constants";
import type { Business } from "@/features/settings/types";

export default function BusinessSettingsPage() {
  const { toast } = useToast();
  const [baseline, setBaseline] = useState<Business>(MOCK_BUSINESS);
  const [draft, setDraft] = useState<Business>(MOCK_BUSINESS);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<{ shopName?: string }>({});
  const [formError, setFormError] = useState<string | null>(null);

  const { isDirty } = useUnsavedChanges(draft, baseline);

  function validate() {
    const next: typeof errors = {};
    if (!draft.shopName.trim()) next.shopName = "Shop name is required.";
    setErrors(next);
    return Object.keys(next).length === 0;
  }

  async function handleSave(e?: FormEvent) {
    e?.preventDefault();
    setFormError(null);
    if (!validate()) return;
    setSaving(true);
    try {
      const saved = await updateBusiness(draft);
      setBaseline(saved);
      toast({ title: "Business details updated", variant: "success" });
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Couldn't save business details.",
      );
    } finally {
      setSaving(false);
    }
  }

  function handleCancel() {
    setDraft(baseline);
    setErrors({});
    setFormError(null);
  }

  return (
    <form onSubmit={handleSave}>
      <PageHeader
        title="Business"
        description="Details shown on invoices and reports."
      />

      {formError && (
        <Alert variant="destructive" className="mt-6">
          <AlertCircle />
          <AlertDescription>{formError}</AlertDescription>
        </Alert>
      )}

      <div className="mt-6 space-y-8 settings-stack">
        <SettingsSection title="Logo">
          <div className="p-4">
            <AvatarUpload
              name={draft.shopName}
              avatarUrl={draft.logoUrl}
              onChange={(logoUrl) => setDraft((d) => ({ ...d, logoUrl }))}
            />
          </div>
        </SettingsSection>

        <SettingsSection title="Shop details">
          <SettingsRow label="Shop name" stacked>
            <Input
              value={draft.shopName}
              onChange={(e) =>
                setDraft((d) => ({ ...d, shopName: e.target.value }))
              }
              aria-invalid={!!errors.shopName}
              aria-describedby={errors.shopName ? "shop-name-error" : undefined}
              className="max-w-sm"
            />
            {errors.shopName && (
              <p id="shop-name-error" role="alert" className="mt-1.5 text-sm text-destructive">
                {errors.shopName}
              </p>
            )}
          </SettingsRow>

          <SettingsRow label="Business type">
            <Select
              value={draft.businessType}
              onValueChange={(v) =>
                setDraft((d) => ({ ...d, businessType: v }))
              }
            >
              <SelectTrigger className="w-52">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {BUSINESS_TYPES.map((type) => (
                  <SelectItem key={type} value={type}>
                    {type}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </SettingsRow>

          <SettingsRow label="PAN / VAT number" stacked>
            <Input
              value={draft.panVatNumber}
              onChange={(e) =>
                setDraft((d) => ({ ...d, panVatNumber: e.target.value }))
              }
              placeholder="123456789"
              className="max-w-sm"
            />
          </SettingsRow>

          <SettingsRow label="Address" stacked>
            <Input
              value={draft.address}
              onChange={(e) =>
                setDraft((d) => ({ ...d, address: e.target.value }))
              }
              className="max-w-sm"
            />
          </SettingsRow>

          <SettingsRow label="Phone">
            <Input
              type="tel"
              value={draft.phone}
              onChange={(e) =>
                setDraft((d) => ({ ...d, phone: e.target.value }))
              }
              className="max-w-xs"
            />
          </SettingsRow>

          <SettingsRow label="Email">
            <Input
              type="email"
              value={draft.email}
              onChange={(e) =>
                setDraft((d) => ({ ...d, email: e.target.value }))
              }
              className="max-w-xs"
            />
          </SettingsRow>
        </SettingsSection>

        <SettingsSection
          title="Billing"
          description="Currency, tax, and invoice numbering."
        >
          <SettingsRow label="Currency" helperText="Used across sales, purchases, and reports.">
            <Select
              value={draft.currency}
              onValueChange={(v) => setDraft((d) => ({ ...d, currency: v }))}
            >
              <SelectTrigger className="w-28">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {CURRENCIES.map((c) => (
                  <SelectItem key={c} value={c}>
                    {c}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </SettingsRow>

          <SettingsRow
            label="Charge tax on sales"
            helperText="Adds a tax line to new invoices."
          >
            <Switch
              checked={draft.taxEnabled}
              onCheckedChange={(v) =>
                setDraft((d) => ({ ...d, taxEnabled: v }))
              }
              aria-label="Charge tax on sales"
            />
          </SettingsRow>

          {draft.taxEnabled && (
            <SettingsRow label="Tax rate" helperText="Percentage applied to each invoice.">
              <div className="relative w-24">
                <Input
                  type="number"
                  min="0"
                  max="100"
                  value={draft.taxRate}
                  onChange={(e) =>
                    setDraft((d) => ({ ...d, taxRate: e.target.value }))
                  }
                  className="pr-7"
                />
                <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">
                  %
                </span>
              </div>
            </SettingsRow>
          )}

          <SettingsRow
            label="Invoice prefix"
            helperText="Shown before the invoice number, e.g. INV-1024."
          >
            <Input
              value={draft.invoicePrefix}
              onChange={(e) =>
                setDraft((d) => ({ ...d, invoicePrefix: e.target.value }))
              }
              className="w-28"
            />
          </SettingsRow>
        </SettingsSection>
      </div>

      <UnsavedChangesBar
        visible={isDirty}
        saving={saving}
        onCancel={handleCancel}
        onSave={() => handleSave()}
      />
    </form>
  );
}
