"use client";

import { useEffect, useState } from "react";
import { Plus, Pencil, Ban, AlertTriangle } from "lucide-react";
import PageHeader from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import StatusBadge from "@/components/ui/status-badge";
import NoViewAccess from "@/components/ui/no-view-access";
import ErrorState from "@/components/ui/error-state";
import CardsSkeleton from "@/components/ui/skeleton-cards";
import { useToast } from "@/components/ui/toast";
import ReasonConfirmDialog from "@/components/admin/reason-confirm-dialog";
import { useAdminPermissions } from "@/features/admin-permissions/use-admin-permissions";
import {
  useAdminPlansList,
  useAdminPlanCreate,
  useAdminPlanUpdate,
  useAdminPlanDeactivate,
  useAdminPlanPreviewImpact,
  type AdminPlanImpact,
} from "@/features/admin-plans/hooks";
import { formatMoney } from "@/utils/format";
import { getErrorMessage } from "@/api/errors";
import type { AdminPlanRow, AdminPlanEntitlement, AdminPlanFeature } from "@/api/admin-types";

export default function AdminPlansPage() {
  const { can } = useAdminPermissions();
  const canView = can("plans", "list");
  const canEdit = can("plans", "update");
  const canDeactivate = can("plans", "deactivate");

  const canCreate = can("plans", "create");
  const { data: plans, isLoading, isError, refetch } = useAdminPlansList();
  const [editingPlan, setEditingPlan] = useState<AdminPlanRow | null>(null);
  const [deactivatingPlan, setDeactivatingPlan] = useState<AdminPlanRow | null>(null);
  const [createOpen, setCreateOpen] = useState(false);

  if (!canView) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="Plans" description="Pricing, entitlements, and feature flags." />
        <NoViewAccess resource="plans" />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Plans" description="Pricing, entitlements, and feature flags.">
        {canCreate && (
          <Button onClick={() => setCreateOpen(true)}>
            <Plus size={14} />
            New plan
          </Button>
        )}
      </PageHeader>

      {isLoading ? (
        <CardsSkeleton count={4} />
      ) : isError || !plans ? (
        <ErrorState onRetry={() => refetch()} />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {plans.map((plan) => (
            <Card key={plan.id}>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle>{plan.name}</CardTitle>
                  <StatusBadge
                    label={plan.isActive ? "Active" : "Deactivated"}
                    className={plan.isActive ? "bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400" : "bg-red-50 dark:bg-red-500/15 text-red-600 dark:text-red-400"}
                  />
                </div>
              </CardHeader>
              <CardContent className="flex flex-col gap-3">
                <p className="text-xl font-semibold text-charcoal dark:text-dark-text">
                  {plan.priceMonthly === -1 ? "Custom" : formatMoney(plan.priceMonthly)}
                  <span className="text-xs font-normal text-muted-foreground dark:text-dark-muted"> /month</span>
                </p>
                <p className="text-xs text-muted-foreground dark:text-dark-muted">
                  {plan.subscriptionCount} active subscriber{plan.subscriptionCount === 1 ? "" : "s"} · {plan.isPublic ? "Public" : "Hidden"}
                </p>
                <div className="flex gap-2">
                  {canEdit && (
                    <Button size="sm" variant="outline" className="flex-1" onClick={() => setEditingPlan(plan)}>
                      <Pencil size={14} />
                      Edit
                    </Button>
                  )}
                  {canDeactivate && plan.isActive && (
                    <Button size="sm" variant="outline" className="flex-1" onClick={() => setDeactivatingPlan(plan)}>
                      <Ban size={14} />
                      Deactivate
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {createOpen && <CreatePlanDialog onClose={() => setCreateOpen(false)} />}
      {editingPlan && <EditPlanDialog plan={editingPlan} onClose={() => setEditingPlan(null)} />}

      {deactivatingPlan && (
        <DeactivatePlanDialog plan={deactivatingPlan} onClose={() => setDeactivatingPlan(null)} />
      )}
    </div>
  );
}

function CreatePlanDialog({ onClose }: { onClose: () => void }) {
  const { toast } = useToast();
  const create = useAdminPlanCreate();

  const [name, setName] = useState("");
  const [priceMonthly, setPriceMonthly] = useState("0");
  const [priceYearly, setPriceYearly] = useState("0");
  const [isPublic, setIsPublic] = useState(false);

  async function handleCreate() {
    if (!name.trim()) return;
    try {
      await create.mutateAsync({
        name: name.trim(),
        priceMonthly: Number(priceMonthly),
        priceYearly: Number(priceYearly),
        isPublic,
        entitlements: [
          { key: "maxBusinesses", label: "Max businesses", limit: 1 },
          { key: "maxStaffPerBusiness", label: "Max staff per business", limit: 1 },
          { key: "maxProductsPerBusiness", label: "Max products per business", limit: 30 },
          { key: "maxInvoicesPerMonth", label: "Max invoices per month", limit: 20 },
        ],
        features: [
          { key: "family_module_enabled", label: "Family workspace", enabled: true },
          { key: "reports_enabled", label: "Reports", enabled: false },
          { key: "export_enabled", label: "CSV export", enabled: false },
        ],
      });
      toast({ title: "Plan created.", variant: "success" });
      onClose();
    } catch (err) {
      toast({ title: "Couldn't create this plan", description: getErrorMessage(err, ""), variant: "error" });
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader><DialogTitle>New plan</DialogTitle></DialogHeader>
        <div className="flex flex-col gap-4">
          <div>
            <label htmlFor="new-plan-name" className="mb-1.5 block text-xs font-medium text-muted-foreground">Name</label>
            <Input id="new-plan-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Growth" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="plan-price-monthly" className="mb-1.5 block text-xs font-medium text-muted-foreground">Monthly price (NPR)</label>
              <Input id="plan-price-monthly" type="number" value={priceMonthly} onChange={(e) => setPriceMonthly(e.target.value)} />
            </div>
            <div>
              <label htmlFor="plan-price-yearly" className="mb-1.5 block text-xs font-medium text-muted-foreground">Yearly price (NPR)</label>
              <Input id="plan-price-yearly" type="number" value={priceYearly} onChange={(e) => setPriceYearly(e.target.value)} />
            </div>
          </div>
          <label className="flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-2 dark:border-dark-border">
            <span className="text-sm text-charcoal dark:text-dark-text">Public (shown on pricing page)</span>
            <Switch checked={isPublic} onCheckedChange={setIsPublic} />
          </label>
          <p className="text-xs text-muted-foreground dark:text-dark-muted">
            Starts with Free-tier entitlements and features — edit it after creating to fine-tune.
          </p>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button disabled={!name.trim()} loading={create.isPending} onClick={handleCreate}>
            Create plan
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function EntitlementRow({
  entitlement,
  onChange,
}: {
  entitlement: AdminPlanEntitlement;
  onChange: (next: AdminPlanEntitlement) => void;
}) {
  const unlimited = entitlement.limit === -1;
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-sm text-charcoal dark:text-dark-text">{entitlement.label}</span>
      <div className="flex items-center gap-2">
        <Input
          type="number"
          min={0}
          className="w-20"
          disabled={unlimited}
          aria-label={entitlement.label}
          value={unlimited ? "" : entitlement.limit}
          onChange={(e) => onChange({ ...entitlement, limit: Number(e.target.value) })}
        />
        <label className="flex items-center gap-1.5 text-xs text-muted-foreground dark:text-dark-muted">
          <Checkbox checked={unlimited} onCheckedChange={(checked) => onChange({ ...entitlement, limit: checked ? -1 : 1 })} />
          Unlimited
        </label>
      </div>
    </div>
  );
}

function FeatureRow({ feature, onChange }: { feature: AdminPlanFeature; onChange: (next: AdminPlanFeature) => void }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-sm text-charcoal dark:text-dark-text">{feature.label}</span>
      <Switch checked={feature.enabled} onCheckedChange={(checked) => onChange({ ...feature, enabled: checked })} aria-label={feature.label} />
    </div>
  );
}

function ImpactSummary({ impact, loading }: { impact: AdminPlanImpact | null; loading: boolean }) {
  if (loading) return <p className="text-xs text-muted-foreground dark:text-dark-muted">Checking impact…</p>;
  if (!impact) return null;
  const overageEntries = Object.entries(impact.overageByEntitlement).filter(([, count]) => count > 0);
  return (
    <div className="rounded-lg border border-border bg-muted/30 p-3 text-xs dark:border-dark-border">
      <p className="font-medium text-charcoal dark:text-dark-text">
        Price changes apply to new purchases and renewals only. {impact.activeSubscriberCount} account(s) are currently on this plan.
      </p>
      {overageEntries.length > 0 ? (
        <ul className="mt-1.5 flex flex-col gap-0.5 text-marigold-dark dark:text-marigold">
          {overageEntries.map(([key, count]) => (
            <li key={key} className="flex items-center gap-1">
              <AlertTriangle size={11} />
              {count} account(s) are already over the proposed &quot;{key}&quot; limit — they keep their existing data but can&apos;t add more.
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-1.5 text-muted-foreground dark:text-dark-muted">No existing accounts exceed the proposed limits.</p>
      )}
    </div>
  );
}

function EditPlanDialog({ plan, onClose }: { plan: AdminPlanRow; onClose: () => void }) {
  const { toast } = useToast();
  const update = useAdminPlanUpdate(plan.id);
  const previewImpact = useAdminPlanPreviewImpact(plan.id);

  const [priceMonthly, setPriceMonthly] = useState(String(plan.priceMonthly));
  const [priceYearly, setPriceYearly] = useState(String(plan.priceYearly));
  const [isPublic, setIsPublic] = useState(plan.isPublic);
  const [entitlements, setEntitlements] = useState(plan.entitlements);
  const [features, setFeatures] = useState(plan.features);
  const [reason, setReason] = useState("");
  const [impact, setImpact] = useState<AdminPlanImpact | null>(null);

  useEffect(() => {
    previewImpact.mutate(entitlements, { onSuccess: setImpact });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entitlements]);

  async function handleSave() {
    if (reason.trim().length < 10) return;
    try {
      await update.mutateAsync({
        reason: reason.trim(),
        priceMonthly: Number(priceMonthly),
        priceYearly: Number(priceYearly),
        isPublic,
        entitlements,
        features,
      });
      toast({ title: "Plan updated.", variant: "success" });
      onClose();
    } catch (err) {
      toast({ title: "That didn't work", description: getErrorMessage(err, ""), variant: "error" });
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-md">
        <DialogHeader><DialogTitle>Edit {plan.name}</DialogTitle></DialogHeader>
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="plan-price-monthly" className="mb-1.5 block text-xs font-medium text-muted-foreground">Monthly price (NPR)</label>
              <Input id="plan-price-monthly" type="number" value={priceMonthly} onChange={(e) => setPriceMonthly(e.target.value)} />
            </div>
            <div>
              <label htmlFor="plan-price-yearly" className="mb-1.5 block text-xs font-medium text-muted-foreground">Yearly price (NPR)</label>
              <Input id="plan-price-yearly" type="number" value={priceYearly} onChange={(e) => setPriceYearly(e.target.value)} />
            </div>
          </div>

          <label className="flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-2 dark:border-dark-border">
            <span className="text-sm text-charcoal dark:text-dark-text">Public (shown on pricing page)</span>
            <Switch checked={isPublic} onCheckedChange={setIsPublic} />
          </label>

          <div className="flex flex-col gap-2">
            <p className="text-xs font-semibold text-muted-foreground dark:text-dark-muted">Entitlements</p>
            {entitlements.map((ent) => (
              <EntitlementRow
                key={ent.key}
                entitlement={ent}
                onChange={(next) => setEntitlements((list) => list.map((e) => (e.key === next.key ? next : e)))}
              />
            ))}
          </div>

          <div className="flex flex-col gap-2">
            <p className="text-xs font-semibold text-muted-foreground dark:text-dark-muted">Features</p>
            {features.map((feat) => (
              <FeatureRow
                key={feat.key}
                feature={feat}
                onChange={(next) => setFeatures((list) => list.map((f) => (f.key === next.key ? next : f)))}
              />
            ))}
          </div>

          <ImpactSummary impact={impact} loading={previewImpact.isPending} />

          <div>
            <label htmlFor="plan-edit-reason" className="mb-1.5 block text-xs font-medium text-muted-foreground">Reason (required, min 10 characters)</label>
            <Textarea id="plan-edit-reason" value={reason} onChange={(e) => setReason(e.target.value)} rows={3} placeholder="Why are you changing this plan?" />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button disabled={reason.trim().length < 10} loading={update.isPending} onClick={handleSave}>
            Save changes
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function DeactivatePlanDialog({ plan, onClose }: { plan: AdminPlanRow; onClose: () => void }) {
  const { toast } = useToast();
  const deactivate = useAdminPlanDeactivate(plan.id);

  async function handleConfirm(reason: string) {
    try {
      await deactivate.mutateAsync(reason);
      toast({ title: `${plan.name} deactivated.`, variant: "success" });
      onClose();
    } catch (err) {
      toast({ title: "Couldn't deactivate this plan", description: getErrorMessage(err, ""), variant: "error" });
      onClose();
    }
  }

  return (
    <ReasonConfirmDialog
      open
      onClose={onClose}
      onConfirm={handleConfirm}
      title={`Deactivate ${plan.name}?`}
      message={
        plan.subscriptionCount > 0
          ? `This plan has ${plan.subscriptionCount} active subscriber(s) — deactivation will be blocked until they're moved to another plan.`
          : "New subscriptions won't be able to choose this plan anymore. Existing subscribers aren't affected (there are none right now)."
      }
      confirmLabel="Deactivate"
      loading={deactivate.isPending}
    />
  );
}
