"use client";

import { useEffect, useState, type FormEvent } from "react";
import { AlertCircle } from "lucide-react";
import PageHeader from "@/components/ui/page-header";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/components/ui/toast";
import { Alert, AlertDescription } from "@/components/ui/alert";
import SettingsSection from "@/features/settings/components/SettingsSection";
import SettingsRow from "@/features/settings/components/SettingsRow";
import UnsavedChangesBar from "@/features/settings/components/UnsavedChangesBar";
import AvatarUpload from "@/features/settings/components/AvatarUpload";
import { useUnsavedChanges } from "@/features/settings/hooks/useUnsavedChanges";
import { useWorkspace } from "@/lib/workspace-context";
import { usePermissions } from "@/features/permissions/use-permissions";
import {
  useBusinessControllerFindOne,
  useBusinessControllerUpdate,
} from "@/api/generated/businesses/businesses";
import { getErrorFields, getErrorMessage } from "@/api/errors";
import type { Business } from "@/api/generated/models/business";
import type { UpdateBusinessDto } from "@/api/generated/models/updateBusinessDto";
import type { BusinessSettingsExtra } from "@/api/manual-types";

const BUSINESS_TYPE_OPTIONS = [
  "Kirana / General Store",
  "Electronics",
  "Pharmacy",
  "Clothing & Apparel",
  "Hardware",
  "Other",
];
const NEPALI_FISCAL_MONTHS = ["Shrawan", "Bhadra", "Ashwin", "Kartik", "Mangsir", "Poush", "Magh", "Falgun", "Chaitra", "Baishakh", "Jestha", "Ashar"];

type Draft = Business & BusinessSettingsExtra;

export default function BusinessSettingsPage() {
  const { toast } = useToast();
  const { activeWorkspace } = useWorkspace();
  const businessId = activeWorkspace?.type === "business" ? activeWorkspace.id : "biz-1";
  const { can } = usePermissions(businessId);
  const canEdit = can("settings", "edit");
  const canDeactivate = can("staff", "delete"); // proxy for owner-only — see docs/backend-gaps.md

  const { data, isLoading, refetch } = useBusinessControllerFindOne(businessId);
  const updateBusiness = useBusinessControllerUpdate();

  const remote = data as unknown as Draft | undefined;
  const [baseline, setBaseline] = useState<Draft | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [panError, setPanError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [deactivateConfirm, setDeactivateConfirm] = useState("");

  useEffect(() => {
    if (!remote) return;
    // Seeds the local draft/baseline once the business loads — not an
    // external-system sync, just a one-time initialization from the query.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setBaseline(remote);
    setDraft(remote);
  }, [remote]);

  const { isDirty } = useUnsavedChanges(draft, baseline);

  if (isLoading || !draft || !baseline) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Business" description="Details shown on invoices and reports." />
        <p className="text-sm text-muted-foreground">Loading…</p>
      </div>
    );
  }

  function update<K extends keyof Draft>(key: K, value: Draft[K]) {
    setDraft((d) => (d ? { ...d, [key]: value } : d));
  }

  async function handleSave(e?: FormEvent) {
    e?.preventDefault();
    if (!draft) return;
    setFormError(null);
    setPanError(null);
    if (draft.panNumber && !/^\d{9}$/.test(draft.panNumber)) {
      setPanError("PAN must be exactly 9 digits.");
      return;
    }
    const payload: Partial<UpdateBusinessDto & BusinessSettingsExtra> = {
      name: draft.name,
      businessType: draft.businessType,
      industry: draft.industry,
      address: draft.address,
      contactNumber: draft.contactNumber,
      email: draft.email,
      website: draft.website,
      logoUrl: draft.logoUrl,
      panNumber: draft.panNumber,
      vatNumber: draft.vatNumber,
      vatRegistered: draft.vatRegistered,
      defaultTaxRate: draft.defaultTaxRate,
      invoiceNumberPrefix: draft.invoiceNumberPrefix,
      invoiceFooterNote: draft.invoiceFooterNote,
      showBsDateOnInvoices: draft.showBsDateOnInvoices,
      currency: draft.currency,
      timezone: draft.timezone,
      fiscalYear: draft.fiscalYear,
      language: draft.language,
    };
    try {
      const saved = await updateBusiness.mutateAsync({ id: businessId, data: payload as UpdateBusinessDto });
      const savedDraft = saved as unknown as Draft;
      setBaseline(savedDraft);
      setDraft(savedDraft);
      toast({ title: "Business settings updated", variant: "success" });
    } catch (err) {
      const fields = getErrorFields(err);
      if (fields?.panNumber) setPanError(fields.panNumber);
      else setFormError(getErrorMessage(err, "Couldn't save business settings."));
    }
  }

  async function handleDeactivate() {
    try {
      await updateBusiness.mutateAsync({ id: businessId, data: { status: "INACTIVE" } as unknown as UpdateBusinessDto });
      toast({ title: "Business deactivated", variant: "success" });
      refetch();
    } catch (err) {
      toast({ title: getErrorMessage(err, "Couldn't deactivate this business"), variant: "error" });
    }
  }

  return (
    <form onSubmit={handleSave}>
      <PageHeader title="Business" description="Details shown on invoices and reports." />

      {formError && (
        <Alert variant="destructive" className="mt-6">
          <AlertCircle />
          <AlertDescription>{formError}</AlertDescription>
        </Alert>
      )}

      <fieldset disabled={!canEdit} className="mt-6 space-y-8 settings-stack disabled:opacity-70">
        <SettingsSection title="Business profile" description="Shown on invoices, receipts, and statements.">
          <div className="p-4">
            <AvatarUpload name={draft.name} avatarUrl={draft.logoUrl || null} onChange={(url) => update("logoUrl", url ?? "")} />
          </div>
          <SettingsRow label="Business name" stacked htmlFor="business-name">
            <Input id="business-name" value={draft.name} onChange={(e) => update("name", e.target.value)} className="max-w-sm" />
          </SettingsRow>
          <SettingsRow label="Business type" htmlFor="business-type">
            <Select value={draft.businessType} onValueChange={(v) => update("businessType", v)}>
              <SelectTrigger id="business-type" className="w-52"><SelectValue /></SelectTrigger>
              <SelectContent>
                {BUSINESS_TYPE_OPTIONS.map((t) => (<SelectItem key={t} value={t}>{t}</SelectItem>))}
              </SelectContent>
            </Select>
          </SettingsRow>
          <SettingsRow label="Industry" stacked htmlFor="business-industry">
            <Input id="business-industry" value={draft.industry} onChange={(e) => update("industry", e.target.value)} className="max-w-sm" />
          </SettingsRow>
          <SettingsRow label="Address" stacked htmlFor="business-address">
            <Input id="business-address" value={draft.address} onChange={(e) => update("address", e.target.value)} className="max-w-sm" />
          </SettingsRow>
          <SettingsRow label="Phone" htmlFor="business-phone">
            <Input id="business-phone" type="tel" value={draft.contactNumber} onChange={(e) => update("contactNumber", e.target.value)} className="max-w-xs" />
          </SettingsRow>
          <SettingsRow label="Email" htmlFor="business-email">
            <Input id="business-email" type="email" value={draft.email} onChange={(e) => update("email", e.target.value)} className="max-w-xs" />
          </SettingsRow>
          <SettingsRow label="Website" htmlFor="business-website">
            <Input id="business-website" value={draft.website} onChange={(e) => update("website", e.target.value)} className="max-w-xs" placeholder="Optional" />
          </SettingsRow>
        </SettingsSection>

        <SettingsSection title="Tax and registration">
          <SettingsRow label="PAN" helperText="9 digits." stacked htmlFor="business-pan">
            <Input
              id="business-pan"
              value={draft.panNumber}
              onChange={(e) => update("panNumber", e.target.value)}
              aria-invalid={!!panError}
              aria-describedby={panError ? "pan-error" : undefined}
              className="max-w-xs"
              placeholder="123456789"
            />
            {panError && <p id="pan-error" role="alert" className="mt-1.5 text-sm text-destructive">{panError}</p>}
          </SettingsRow>
          <SettingsRow label="VAT registered" helperText="Switches invoice heading between Tax Invoice and Invoice." htmlFor="business-vat-registered">
            <Switch id="business-vat-registered" checked={draft.vatRegistered} onCheckedChange={(v) => update("vatRegistered", v)} aria-label="VAT registered" />
          </SettingsRow>
          {draft.vatRegistered && (
            <SettingsRow label="VAT number" stacked htmlFor="business-vat-number">
              <Input id="business-vat-number" value={draft.vatNumber} onChange={(e) => update("vatNumber", e.target.value)} className="max-w-xs" />
            </SettingsRow>
          )}
          <SettingsRow label="Default tax rate" helperText="Fallback rate for new products without their own." htmlFor="business-tax-rate">
            <div className="relative w-24">
              <Input
                id="business-tax-rate"
                type="number"
                min="0"
                max="100"
                value={draft.defaultTaxRate}
                onChange={(e) => update("defaultTaxRate", Number(e.target.value) || 0)}
                className="pr-7"
              />
              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">%</span>
            </div>
          </SettingsRow>
        </SettingsSection>

        <SettingsSection title="Invoicing">
          <SettingsRow label="Invoice prefix" helperText={`Next invoice will look like ${draft.invoiceNumberPrefix || "INV-"}00001.`} htmlFor="business-invoice-prefix">
            <Input id="business-invoice-prefix" value={draft.invoiceNumberPrefix} onChange={(e) => update("invoiceNumberPrefix", e.target.value)} className="w-28" />
          </SettingsRow>
          <SettingsRow label="Footer note" stacked helperText="Shown at the bottom of printed invoices." htmlFor="business-footer-note">
            <Textarea id="business-footer-note" value={draft.invoiceFooterNote} onChange={(e) => update("invoiceFooterNote", e.target.value)} rows={2} className="max-w-sm" />
          </SettingsRow>
          <SettingsRow label="Show BS date on invoices" helperText="Adds the Nepali Bikram Sambat date alongside AD." htmlFor="business-show-bs-date">
            <Switch id="business-show-bs-date" checked={draft.showBsDateOnInvoices} onCheckedChange={(v) => update("showBsDateOnInvoices", v)} aria-label="Show BS date on invoices" />
          </SettingsRow>
        </SettingsSection>

        <SettingsSection title="Regional">
          <SettingsRow label="Currency" helperText="Used across sales, purchases, and reports." htmlFor="business-currency">
            <Input id="business-currency" value={draft.currency} disabled className="w-24" />
          </SettingsRow>
          <SettingsRow label="Timezone" htmlFor="business-timezone">
            <Input id="business-timezone" value={draft.timezone} disabled className="w-40" />
          </SettingsRow>
          <SettingsRow label="Fiscal year starts" htmlFor="business-fiscal-year">
            <Select value={draft.fiscalYear || "Shrawan"} onValueChange={(v) => update("fiscalYear", v)}>
              <SelectTrigger id="business-fiscal-year" className="w-32"><SelectValue /></SelectTrigger>
              <SelectContent>
                {NEPALI_FISCAL_MONTHS.map((m) => (<SelectItem key={m} value={m}>{m}</SelectItem>))}
              </SelectContent>
            </Select>
          </SettingsRow>
          <SettingsRow label="Language" htmlFor="business-language">
            <Select value={draft.language} onValueChange={(v) => update("language", v)}>
              <SelectTrigger id="business-language" className="w-32"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="en">English</SelectItem>
                <SelectItem value="ne">नेपाली</SelectItem>
              </SelectContent>
            </Select>
          </SettingsRow>
        </SettingsSection>

        {canDeactivate && (
          <SettingsSection title="Danger zone" danger>
            <SettingsRow
              label="Deactivate this business"
              helperText="Staff lose access immediately. Data is kept, not deleted."
              stacked
              htmlFor="business-deactivate-confirm"
            >
              <p className="text-sm text-muted-foreground">
                Type <strong>{draft.name}</strong> to confirm.
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-3">
                <Input
                  id="business-deactivate-confirm"
                  value={deactivateConfirm}
                  onChange={(e) => setDeactivateConfirm(e.target.value)}
                  className="max-w-xs"
                  placeholder={draft.name}
                />
                <button
                  type="button"
                  disabled={deactivateConfirm !== draft.name || draft.status === "INACTIVE"}
                  onClick={handleDeactivate}
                  className="rounded-lg bg-destructive px-4 py-2 text-sm font-semibold text-destructive-foreground transition-opacity disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {draft.status === "INACTIVE" ? "Already deactivated" : "Deactivate business"}
                </button>
              </div>
            </SettingsRow>
          </SettingsSection>
        )}
      </fieldset>

      <UnsavedChangesBar
        visible={isDirty && canEdit}
        saving={updateBusiness.isPending}
        onCancel={() => setDraft(baseline)}
        onSave={() => handleSave()}
      />
    </form>
  );
}
