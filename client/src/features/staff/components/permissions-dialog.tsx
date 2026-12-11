"use client";

import { useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select";
import { useToast } from "@/components/ui/toast";
import { getErrorMessage } from "@/api/errors";
import { usePermissionCatalog } from "@/features/permissions/use-permissions";
import { useUpdateStaffPermissions } from "@/features/staff/hooks";
import GroupedPermissionsEditor from "@/features/staff/components/grouped-permissions-editor";
import { ROLE_PRESET_NAMES, ROLE_PRESETS, unflattenPermissions, flattenPermissions, type RolePreset } from "@/features/staff/role-presets";
import type { Staff } from "@/api/generated/models/staff";
import type { EffectivePermissions } from "@/api/manual-types";

export default function PermissionsDialog({
  businessId,
  staff,
  open,
  onOpenChange,
  onSuccess,
}: {
  businessId: string;
  staff: Staff | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess?: () => void;
}) {
  const { toast } = useToast();
  const { data: catalog } = usePermissionCatalog();
  const updatePermissions = useUpdateStaffPermissions(businessId);

  const [role, setRole] = useState<RolePreset>("Custom");
  const [value, setValue] = useState<EffectivePermissions>({});

  useEffect(() => {
    if (!staff) return;
    // Seeds the editor's local state from whichever staff member the
    // dialog was opened for.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setRole((ROLE_PRESET_NAMES as string[]).includes(staff.role) ? (staff.role as RolePreset) : "Custom");
    setValue(unflattenPermissions(staff.permissions));
  }, [staff]);

  if (!catalog || !staff) return null;

  function applyRoleDefaults(nextRole: RolePreset) {
    setRole(nextRole);
    setValue(ROLE_PRESETS[nextRole]);
  }

  async function handleSave() {
    if (!catalog) return;
    try {
      await updatePermissions.mutateAsync({
        id: staff!.id,
        permissions: flattenPermissions(catalog.resources, value),
      });
      toast({ title: "Permissions updated", variant: "success" });
      onOpenChange(false);
      onSuccess?.();
    } catch (err) {
      toast({ title: getErrorMessage(err, "Couldn't update permissions"), variant: "error" });
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Permissions — {staff.name}</DialogTitle>
        </DialogHeader>
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-end gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="permissions-role">Role</Label>
              <Select value={role} onValueChange={(v) => setRole(v as RolePreset)}>
                <SelectTrigger id="permissions-role" className="w-44"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {ROLE_PRESET_NAMES.map((r) => (
                    <SelectItem key={r} value={r}>{r}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Button type="button" variant="outline" size="sm" onClick={() => applyRoleDefaults(role)}>
              Reset to role defaults
            </Button>
          </div>

          <GroupedPermissionsEditor catalog={catalog} value={value} onChange={setValue} />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={handleSave} loading={updatePermissions.isPending}>Save permissions</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
