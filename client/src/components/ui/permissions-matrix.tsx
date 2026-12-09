"use client";

import { Checkbox } from "@/components/ui/checkbox";
import type { PermissionCatalog, EffectivePermissions } from "@/api/manual-types";
import { cn } from "cn";

export interface PermissionsMatrixProps {
  catalog: PermissionCatalog;
  value: EffectivePermissions;
  onChange: (value: EffectivePermissions) => void;
  disabled?: boolean;
}

/** Resources x actions grid, built directly from the (mocked) permission catalog shape. */
export default function PermissionsMatrix({
  catalog,
  value,
  onChange,
  disabled,
}: PermissionsMatrixProps) {
  const actionKeys: string[] = [];
  const actionLabels: Record<string, string> = {};
  for (const resource of catalog.resources) {
    for (const action of resource.actions) {
      if (!actionKeys.includes(action.key)) {
        actionKeys.push(action.key);
        actionLabels[action.key] = action.label;
      }
    }
  }

  function toggle(resourceKey: string, actionKey: string) {
    if (disabled) return;
    const current = new Set(value[resourceKey] ?? []);
    if (current.has(actionKey)) current.delete(actionKey);
    else current.add(actionKey);
    onChange({ ...value, [resourceKey]: Array.from(current) });
  }

  return (
    <div className="overflow-x-auto rounded-xl border border-border">
      <table className="w-full min-w-[480px] border-collapse text-sm">
        <thead>
          <tr className="border-b border-border bg-muted/40">
            <th className="px-3 py-2 text-left text-xs font-semibold text-muted-foreground">
              Resource
            </th>
            {actionKeys.map((key) => (
              <th
                key={key}
                className="px-3 py-2 text-center text-xs font-semibold text-muted-foreground"
              >
                {actionLabels[key]}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {catalog.resources.map((resource, i) => {
            const allowedActionKeys = new Set(resource.actions.map((a) => a.key));
            return (
              <tr
                key={resource.key}
                className={cn(i % 2 === 1 && "bg-muted/20")}
              >
                <td className="px-3 py-2 font-medium text-foreground">
                  {resource.label}
                </td>
                {actionKeys.map((actionKey) => {
                  if (!allowedActionKeys.has(actionKey)) {
                    return (
                      <td
                        key={actionKey}
                        className="px-3 py-2 text-center text-muted-foreground/30"
                      >
                        —
                      </td>
                    );
                  }
                  const checked = (value[resource.key] ?? []).includes(actionKey);
                  return (
                    <td key={actionKey} className="px-3 py-2 text-center">
                      <Checkbox
                        checked={checked}
                        disabled={disabled}
                        onCheckedChange={() => toggle(resource.key, actionKey)}
                        aria-label={`${resource.label} - ${actionLabels[actionKey]}`}
                      />
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
