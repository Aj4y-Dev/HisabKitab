"use client";

import { useState, type FormEvent } from "react";
import { AlertCircle } from "lucide-react";
import PageHeader from "@/components/ui/page-header";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { useToast } from "@/components/ui/toast";
import SettingsSection from "@/features/settings/components/SettingsSection";
import SettingsRow from "@/features/settings/components/SettingsRow";
import UnsavedChangesBar from "@/features/settings/components/UnsavedChangesBar";
import PasswordStrengthMeter from "@/features/settings/components/PasswordStrengthMeter";
import { useUnsavedChanges } from "@/features/settings/hooks/useUnsavedChanges";
import { useAuthControllerChangePassword } from "@/api/generated/auth/auth";
import { getErrorMessage } from "@/api/errors";
import { useSessions, useInvalidateSessions, useRevokeSession } from "@/features/security/hooks";
import SessionList from "@/features/security/components/session-list";
import DangerZone from "@/features/security/components/danger-zone";

const EMPTY_PASSWORD_FORM = { currentPassword: "", newPassword: "", confirmPassword: "" };

export default function SecuritySettingsPage() {
  const { toast } = useToast();

  const [draft, setDraft] = useState(EMPTY_PASSWORD_FORM);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const { isDirty } = useUnsavedChanges(draft, EMPTY_PASSWORD_FORM);
  const changePassword = useAuthControllerChangePassword();

  const { data: sessions, isLoading: sessionsLoading } = useSessions();
  const invalidateSessions = useInvalidateSessions();
  const revokeSession = useRevokeSession();
  const [signingOutId, setSigningOutId] = useState<string | null>(null);
  const [signingOutAll, setSigningOutAll] = useState(false);

  function validate() {
    const next: Record<string, string> = {};
    if (!draft.currentPassword) next.currentPassword = "Enter your current password.";
    if (draft.newPassword.length < 8) next.newPassword = "New password must be at least 8 characters.";
    if (draft.confirmPassword !== draft.newPassword) next.confirmPassword = "Passwords don't match.";
    setErrors(next);
    return Object.keys(next).length === 0;
  }

  async function handleSave(e?: FormEvent) {
    e?.preventDefault();
    setFormError(null);
    if (!validate()) return;
    try {
      await changePassword.mutateAsync({ data: { currentPassword: draft.currentPassword, newPassword: draft.newPassword } });
      setDraft(EMPTY_PASSWORD_FORM);
      setErrors({});
      invalidateSessions();
      toast({
        title: "Password updated",
        description: "This device stays signed in — every other session was signed out.",
        variant: "success",
      });
    } catch (err) {
      setFormError(getErrorMessage(err, "Couldn't update your password."));
    }
  }

  function handleCancel() {
    setDraft(EMPTY_PASSWORD_FORM);
    setErrors({});
    setFormError(null);
  }

  async function handleRevoke(id: string) {
    setSigningOutId(id);
    try {
      await revokeSession.mutateAsync(id);
      invalidateSessions();
      toast({ title: "Session signed out", variant: "success" });
    } catch (err) {
      toast({ title: "Couldn't sign out that session", description: getErrorMessage(err, ""), variant: "error" });
    } finally {
      setSigningOutId(null);
    }
  }

  async function handleRevokeAllOthers() {
    if (!sessions) return;
    setSigningOutAll(true);
    try {
      const others = sessions.filter((s) => !s.isCurrent);
      await Promise.all(others.map((s) => revokeSession.mutateAsync(s.id)));
      invalidateSessions();
      toast({ title: "Signed out of all other sessions", variant: "success" });
    } catch (err) {
      toast({ title: "Couldn't sign out other sessions", description: getErrorMessage(err, ""), variant: "error" });
    } finally {
      setSigningOutAll(false);
    }
  }

  const otherSessionsCount = (sessions ?? []).filter((s) => !s.isCurrent).length;

  return (
    <div>
      <PageHeader title="Security" description="Manage your password and active sessions." />

      <div className="mt-6 space-y-8 settings-stack">
        <form onSubmit={handleSave}>
          <SettingsSection title="Change password">
            {formError && (
              <div className="p-4 pb-0">
                <Alert variant="destructive">
                  <AlertCircle />
                  <AlertDescription>{formError}</AlertDescription>
                </Alert>
              </div>
            )}
            <SettingsRow label="Current password" stacked htmlFor="current-password">
              <Input
                id="current-password"
                type="password"
                autoComplete="current-password"
                value={draft.currentPassword}
                onChange={(e) => setDraft((d) => ({ ...d, currentPassword: e.target.value }))}
                aria-invalid={!!errors.currentPassword}
                aria-describedby={errors.currentPassword ? "current-password-error" : undefined}
                className="max-w-sm"
              />
              {errors.currentPassword && (
                <p id="current-password-error" role="alert" className="mt-1.5 text-sm text-destructive">{errors.currentPassword}</p>
              )}
            </SettingsRow>

            <SettingsRow label="New password" stacked htmlFor="new-password">
              <Input
                id="new-password"
                type="password"
                autoComplete="new-password"
                value={draft.newPassword}
                onChange={(e) => setDraft((d) => ({ ...d, newPassword: e.target.value }))}
                aria-invalid={!!errors.newPassword}
                aria-describedby={errors.newPassword ? "new-password-error" : undefined}
                className="max-w-sm"
              />
              <div className="max-w-sm">
                <PasswordStrengthMeter password={draft.newPassword} />
              </div>
              {errors.newPassword && (
                <p id="new-password-error" role="alert" className="mt-1.5 text-sm text-destructive">{errors.newPassword}</p>
              )}
            </SettingsRow>

            <SettingsRow label="Confirm new password" stacked htmlFor="confirm-new-password">
              <Input
                id="confirm-new-password"
                type="password"
                autoComplete="new-password"
                value={draft.confirmPassword}
                onChange={(e) => setDraft((d) => ({ ...d, confirmPassword: e.target.value }))}
                aria-invalid={!!errors.confirmPassword}
                aria-describedby={errors.confirmPassword ? "confirm-password-error" : undefined}
                className="max-w-sm"
              />
              {errors.confirmPassword && (
                <p id="confirm-password-error" role="alert" className="mt-1.5 text-sm text-destructive">{errors.confirmPassword}</p>
              )}
            </SettingsRow>
          </SettingsSection>

          <UnsavedChangesBar visible={isDirty} saving={changePassword.isPending} onCancel={handleCancel} onSave={() => handleSave()} />
        </form>

        <SettingsSection
          title="Active sessions"
          description="Devices currently signed in to your account."
          action={
            otherSessionsCount > 0 ? (
              <Button variant="outline" size="sm" loading={signingOutAll} onClick={handleRevokeAllOthers}>
                Sign out all other sessions
              </Button>
            ) : undefined
          }
        >
          {sessionsLoading ? (
            <div className="p-4"><div className="h-16 animate-pulse rounded-lg bg-muted" /></div>
          ) : (
            <SessionList sessions={sessions ?? []} onRevoke={handleRevoke} revokingId={signingOutId} />
          )}
        </SettingsSection>

        <DangerZone />
      </div>
    </div>
  );
}
