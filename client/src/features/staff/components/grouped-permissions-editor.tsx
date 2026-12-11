"use client";

import { AlertTriangle } from "lucide-react";
import PermissionsMatrix from "@/components/ui/permissions-matrix";
import { SENSITIVE_PERMISSIONS } from "@/features/staff/role-presets";
import type { PermissionCatalog, EffectivePermissions } from "@/api/manual-types";

/** UI grouping only — matches the Phase 6 spec's area labels, independent of the flat resource/action catalog itself. */
const AREA_GROUPS: { label: string; resourceKeys: string[] }[] = [
  { label: "Sales", resourceKeys: ["invoices"] },
  { label: "Products and stock", resourceKeys: ["products", "categories", "stock"] },
  { label: "Customers and khata", resourceKeys: ["customers", "khata"] },
  { label: "Purchases and suppliers", resourceKeys: ["purchases", "suppliers"] },
  { label: "Expenses", resourceKeys: ["expenses"] },
  { label: "Reports", resourceKeys: ["reports"] },
  { label: "Staff", resourceKeys: ["staff"] },
  { label: "Settings", resourceKeys: ["settings"] },
];

export default function GroupedPermissionsEditor({
  catalog,
  value,
  onChange,
  disabled,
}: {
  catalog: PermissionCatalog;
  value: EffectivePermissions;
  onChange: (value: EffectivePermissions) => void;
  disabled?: boolean;
}) {
  const activeSensitive = SENSITIVE_PERMISSIONS.filter((s) => (value[s.resource] ?? []).includes(s.action));

  return (
    <div className="flex flex-col gap-5">
      {activeSensitive.length > 0 && (
        <div className="flex flex-col gap-1.5 rounded-lg border border-marigold/40 bg-marigold-light/30 px-3.5 py-2.5 text-sm text-warning dark:border-marigold/30 dark:bg-marigold/10 dark:text-marigold">
          {activeSensitive.map((s) => (
            <div key={`${s.resource}.${s.action}`} className="flex items-start gap-1.5">
              <AlertTriangle size={14} className="mt-0.5 shrink-0" />
              <span>{s.warning}</span>
            </div>
          ))}
        </div>
      )}

      {AREA_GROUPS.map((group) => {
        const groupCatalog: PermissionCatalog = {
          resources: catalog.resources.filter((r) => group.resourceKeys.includes(r.key)),
        };
        if (groupCatalog.resources.length === 0) return null;
        return (
          <div key={group.label} className="flex flex-col gap-2">
            <p className="text-sm font-semibold text-charcoal dark:text-dark-text">{group.label}</p>
            <PermissionsMatrix catalog={groupCatalog} value={value} onChange={onChange} disabled={disabled} />
          </div>
        );
      })}
    </div>
  );
}
