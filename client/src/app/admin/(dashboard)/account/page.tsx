"use client";

import { useState, type FormEvent } from "react";
import { ShieldCheck, ShieldAlert } from "lucide-react";
import PageHeader from "@/components/ui/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { useToast } from "@/components/ui/toast";
import PasswordStrengthMeter from "@/features/settings/components/PasswordStrengthMeter";
import SessionList from "@/features/security/components/session-list";
import { useAdminAuth } from "@/lib/admin-auth-context";
import { useAdminMySessions, useAdminRevokeSession, useAdminChangePassword } from "@/features/admin-account/hooks";
import { groupPermissionsByResource, resourceLabel, actionLabel } from "@/features/admin-permissions/matrix";
import { getErrorMessage } from "@/api/errors";

const ROLE_LABEL: Record<string, string> = {
  SUPER_ADMIN: "Super Admin",
  SUPPORT: "Support",
  BILLING: "Billing",
  MODERATOR: "Moderator",
  ANALYST: "Analyst",
};

const MIN_PASSWORD_LENGTH = 12;
const EMPTY_FORM = { currentPassword: "", newPassword: "", confirmPassword: "" };

export default function AdminAccountPage() {
  const { toast } = useToast();
  const { admin } = useAdminAuth();

  const [draft, setDraft] = useState(EMPTY_FORM);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const changePassword = useAdminChangePassword();

  const { data: sessions, isLoading: sessionsLoading, refetch: refetchSessions } = useAdminMySessions();
  const revokeSession = useAdminRevokeSession();
  const [revokingId, setRevokingId] = useState<string | null>(null);

  const permissionGroups = groupPermissionsByResource(admin?.permissions ?? []);

  function validate() {
    const next: Record<string, string> = {};
    if (!draft.currentPassword) next.currentPassword = "Enter your current password.";
    if (draft.newPassword.length < MIN_PASSWORD_LENGTH) next.newPassword = `New password must be at least ${MIN_PASSWORD_LENGTH} characters.`;
    if (draft.confirmPassword !== draft.newPassword) next.confirmPassword = "Passwords don't match.";
    setErrors(next);
    return Object.keys(next).length === 0;
  }

  async function handleChangePassword(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    if (!validate()) return;
    try {
      await changePassword.mutateAsync({ currentPassword: draft.currentPassword, newPassword: draft.newPassword });
      setDraft(EMPTY_FORM);
      setErrors({});
      refetchSessions();
      toast({ title: "Password changed", description: "This session stays signed in — every other session was signed out.", variant: "success" });
    } catch (err) {
      setFormError(getErrorMessage(err, "Couldn't change your password."));
    }
  }

  async function handleRevoke(id: string) {
    setRevokingId(id);
    try {
      await revokeSession.mutateAsync(id);
      toast({ title: "Session signed out", variant: "success" });
    } catch (err) {
      toast({ title: "Couldn't sign out that session", description: getErrorMessage(err, ""), variant: "error" });
    } finally {
      setRevokingId(null);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="My Account" description="Your profile, permissions, password, and active sessions." />

      <Card>
        <CardHeader><CardTitle>Profile</CardTitle></CardHeader>
        <CardContent className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <div>
              <p className="text-sm font-medium text-charcoal dark:text-dark-text">{admin?.fullName}</p>
              <p className="text-sm text-muted-foreground dark:text-dark-muted">{admin?.email}</p>
            </div>
            <Badge variant="secondary">{admin ? ROLE_LABEL[admin.roleName] : ""}</Badge>
          </div>
          <div className="flex items-center gap-2 text-sm">
            {admin?.mfaEnabled ? (
              <>
                <ShieldCheck size={16} className="text-emerald-600 dark:text-emerald-400" />
                <span className="text-charcoal dark:text-dark-text">Two-factor authentication is enabled.</span>
              </>
            ) : (
              <>
                <ShieldAlert size={16} className="text-marigold-dark dark:text-marigold" />
                <span className="text-charcoal dark:text-dark-text">Two-factor authentication is not enabled.</span>
              </>
            )}
          </div>
          <p className="text-xs text-muted-foreground dark:text-dark-muted">
            To reset MFA on this account, ask a Super Admin to use Admins → Reset MFA.
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>My permissions</CardTitle></CardHeader>
        <CardContent className="flex flex-col gap-3">
          {permissionGroups.length === 0 ? (
            <p className="text-sm text-muted-foreground dark:text-dark-muted">No permissions granted.</p>
          ) : (
            permissionGroups.map((g) => (
              <div key={g.resource} className="flex flex-wrap items-start justify-between gap-2 border-b border-border pb-3 last:border-0 last:pb-0 dark:border-dark-border">
                <span className="text-sm font-medium text-charcoal dark:text-dark-text">{resourceLabel(g.resource)}</span>
                <div className="flex flex-wrap gap-1.5">
                  {g.actions.map((a) => (
                    <Badge key={a} variant="secondary">{actionLabel(a)}</Badge>
                  ))}
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      <form onSubmit={handleChangePassword}>
        <Card>
          <CardHeader><CardTitle>Change password</CardTitle></CardHeader>
          <CardContent className="flex flex-col gap-4">
            {formError && (
              <Alert variant="destructive">
                <AlertDescription>{formError}</AlertDescription>
              </Alert>
            )}
            <div className="max-w-sm">
              <label htmlFor="admin-current-password" className="mb-1.5 block text-xs font-medium text-muted-foreground">Current password</label>
              <Input
                id="admin-current-password"
                type="password"
                autoComplete="current-password"
                value={draft.currentPassword}
                onChange={(e) => setDraft((d) => ({ ...d, currentPassword: e.target.value }))}
                aria-invalid={!!errors.currentPassword}
                aria-describedby={errors.currentPassword ? "admin-current-password-error" : undefined}
              />
              {errors.currentPassword && <p id="admin-current-password-error" role="alert" className="mt-1.5 text-sm text-destructive">{errors.currentPassword}</p>}
            </div>
            <div className="max-w-sm">
              <label htmlFor="admin-new-password" className="mb-1.5 block text-xs font-medium text-muted-foreground">New password (min {MIN_PASSWORD_LENGTH} characters)</label>
              <Input
                id="admin-new-password"
                type="password"
                autoComplete="new-password"
                value={draft.newPassword}
                onChange={(e) => setDraft((d) => ({ ...d, newPassword: e.target.value }))}
                aria-invalid={!!errors.newPassword}
                aria-describedby={errors.newPassword ? "admin-new-password-error" : undefined}
              />
              <PasswordStrengthMeter password={draft.newPassword} />
              {errors.newPassword && <p id="admin-new-password-error" role="alert" className="mt-1.5 text-sm text-destructive">{errors.newPassword}</p>}
            </div>
            <div className="max-w-sm">
              <label htmlFor="admin-confirm-password" className="mb-1.5 block text-xs font-medium text-muted-foreground">Confirm new password</label>
              <Input
                id="admin-confirm-password"
                type="password"
                autoComplete="new-password"
                value={draft.confirmPassword}
                onChange={(e) => setDraft((d) => ({ ...d, confirmPassword: e.target.value }))}
                aria-invalid={!!errors.confirmPassword}
                aria-describedby={errors.confirmPassword ? "admin-confirm-password-error" : undefined}
              />
              {errors.confirmPassword && <p id="admin-confirm-password-error" role="alert" className="mt-1.5 text-sm text-destructive">{errors.confirmPassword}</p>}
            </div>
            <p className="text-xs text-muted-foreground dark:text-dark-muted">Changing your password keeps this session signed in and signs every other session out.</p>
            <div>
              <Button type="submit" loading={changePassword.isPending}>Change password</Button>
            </div>
          </CardContent>
        </Card>
      </form>

      <Card>
        <CardHeader><CardTitle>My sessions</CardTitle></CardHeader>
        <CardContent className="p-0">
          {sessionsLoading ? (
            <div className="p-4"><div className="h-16 animate-pulse rounded-lg bg-muted" /></div>
          ) : (
            <SessionList sessions={sessions ?? []} onRevoke={handleRevoke} revokingId={revokingId} />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
