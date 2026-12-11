"use client";

import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select";
import { useToast } from "@/components/ui/toast";
import { getErrorCode, getErrorMessage } from "@/api/errors";
import { usePermissionCatalog } from "@/features/permissions/use-permissions";
import { useInviteStaff } from "@/features/staff/hooks";
import GroupedPermissionsEditor from "@/features/staff/components/grouped-permissions-editor";
import { ROLE_PRESET_NAMES, ROLE_PRESETS, type RolePreset } from "@/features/staff/role-presets";

export default function InviteDialog({
  businessId,
  open,
  onOpenChange,
  onSuccess,
}: {
  businessId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess?: () => void;
}) {
  const { toast } = useToast();
  const { data: catalog } = usePermissionCatalog();
  const inviteStaff = useInviteStaff(businessId);

  const [identifier, setIdentifier] = useState("");
  const [role, setRole] = useState<RolePreset>("Cashier");

  async function handleSubmit() {
    if (!identifier.trim()) {
      toast({ title: "Enter an email or phone number", variant: "error" });
      return;
    }
    const isEmail = identifier.includes("@");
    try {
      await inviteStaff.mutateAsync({ [isEmail ? "email" : "phone"]: identifier.trim(), role });
      toast({ title: "Invite sent", variant: "success" });
      onOpenChange(false);
      setIdentifier("");
      onSuccess?.();
    } catch (err) {
      if (getErrorCode(err) === "PLAN_LIMIT_REACHED") return;
      toast({ title: getErrorMessage(err, "Couldn't send invite"), variant: "error" });
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Invite staff</DialogTitle>
        </DialogHeader>
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="invite-identifier">Email or phone</Label>
              <Input id="invite-identifier" value={identifier} onChange={(e) => setIdentifier(e.target.value)} placeholder="you@business.com or 98XXXXXXXX" />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="invite-role">Role</Label>
              <Select value={role} onValueChange={(v) => setRole(v as RolePreset)}>
                <SelectTrigger id="invite-role" className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {ROLE_PRESET_NAMES.filter((r) => r !== "Custom").map((r) => (
                    <SelectItem key={r} value={r}>{r}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <p className="text-sm font-medium text-charcoal dark:text-dark-text">Default permissions for {role}</p>
            {catalog && <GroupedPermissionsEditor catalog={catalog} value={ROLE_PRESETS[role]} onChange={() => {}} disabled />}
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={handleSubmit} loading={inviteStaff.isPending}>Send invite</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
