"use client";

import { useState } from "react";
import { AlertTriangle } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NotWiredBadge } from "@/components/dev/not-wired-badge";
import { useToast } from "@/components/ui/toast";
import { useAuth } from "@/lib/auth-context";
import { useDeleteAccount } from "@/features/security/hooks";
import { getErrorMessage } from "@/api/errors";

export default function DangerZone() {
  const { user } = useAuth();
  const { toast } = useToast();
  const deleteAccount = useDeleteAccount();
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);

  const emailMatches = !!user?.email && email.trim().toLowerCase() === user.email.toLowerCase();
  const canSubmit = emailMatches && password.length > 0;

  function reset() {
    setEmail("");
    setPassword("");
    setError(null);
  }

  async function handleConfirm() {
    setError(null);
    try {
      const result = await deleteAccount.mutateAsync({ email, password });
      toast({ title: "Account deletion scheduled", description: result.message, variant: "warning" });
      setOpen(false);
      reset();
    } catch (err) {
      setError(getErrorMessage(err, "Couldn't delete your account. Check your password and try again."));
    }
  }

  return (
    <div className="rounded-xl border border-red-200 bg-red-50/40 dark:border-red-500/30 dark:bg-red-500/5">
      <div className="flex items-center justify-between gap-2 border-b border-red-200 px-4 py-3 dark:border-red-500/30">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-red-700 dark:text-red-400">
          <AlertTriangle size={15} />
          Danger zone
        </h2>
        <NotWiredBadge gap="38. Delete account (POST /auth/delete-account) has no real endpoint" />
      </div>
      <div className="p-4">
        <p className="text-sm font-medium text-charcoal dark:text-dark-text">Delete account</p>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-muted-foreground">
          <li>Your account enters a 30-day grace period before anything is permanently removed.</li>
          <li>All your businesses and families are suspended immediately — no one can access them, including you.</li>
          <li>Staff members and family members are notified that the workspace is suspended.</li>
          <li>Contact support any time in the next 30 days to restore your account.</li>
          <li>After 30 days, everything is permanently deleted and can&apos;t be recovered.</li>
        </ul>
        <Button variant="destructive" size="sm" className="mt-4" onClick={() => setOpen(true)}>
          Delete my account
        </Button>
      </div>

      <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) reset(); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete your account?</DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-4">
            <p className="text-sm text-muted-foreground">
              This starts a 30-day grace period. Type your email and current password to confirm.
            </p>
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            <div>
              <Label htmlFor="delete-email">Your email</Label>
              <Input id="delete-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
            </div>
            <div>
              <Label htmlFor="delete-password">Current password</Label>
              <Input id="delete-password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button variant="destructive" disabled={!canSubmit} loading={deleteAccount.isPending} onClick={handleConfirm}>
              Delete my account
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
