"use client";

import { useState, type FormEvent } from "react";
import { ShieldCheck, ShieldOff, AlertCircle } from "lucide-react";
import PageHeader from "@/components/ui/page-header";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { useToast } from "@/components/ui/toast";
import SettingsSection from "@/features/settings/components/SettingsSection";
import SettingsRow from "@/features/settings/components/SettingsRow";
import UnsavedChangesBar from "@/features/settings/components/UnsavedChangesBar";
import PasswordStrengthMeter from "@/features/settings/components/PasswordStrengthMeter";
import SessionList from "@/features/settings/components/SessionList";
import DangerZone from "@/features/settings/components/DangerZone";
import { useUnsavedChanges } from "@/features/settings/hooks/useUnsavedChanges";
import {
  changePassword,
  setTwoFactorStatus,
  signOutSession,
  signOutAllOtherSessions,
  deleteAccount,
} from "@/features/settings/services/securityService";
import {
  MOCK_SESSIONS,
  MOCK_TWO_FACTOR_STATUS,
  MOCK_BUSINESS,
} from "@/features/settings/data";
import type { TwoFactorStatus } from "@/features/settings/types";

const EMPTY_PASSWORD_FORM = {
  currentPassword: "",
  newPassword: "",
  confirmPassword: "",
};

export default function SecuritySettingsPage() {
  const { toast } = useToast();

  // Change password
  const [draft, setDraft] = useState(EMPTY_PASSWORD_FORM);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const { isDirty } = useUnsavedChanges(draft, EMPTY_PASSWORD_FORM);

  // Two-factor
  const [twoFactor, setTwoFactor] = useState<TwoFactorStatus>(
    MOCK_TWO_FACTOR_STATUS,
  );
  const [savingTwoFactor, setSavingTwoFactor] = useState(false);

  // Sessions
  const [sessions, setSessions] = useState(MOCK_SESSIONS);
  const [signingOutId, setSigningOutId] = useState<string | null>(null);
  const [signingOutAll, setSigningOutAll] = useState(false);

  function validate() {
    const next: Record<string, string> = {};
    if (!draft.currentPassword) next.currentPassword = "Enter your current password.";
    if (draft.newPassword.length < 8)
      next.newPassword = "New password must be at least 8 characters.";
    if (draft.confirmPassword !== draft.newPassword)
      next.confirmPassword = "Passwords don't match.";
    setErrors(next);
    return Object.keys(next).length === 0;
  }

  async function handleSave(e?: FormEvent) {
    e?.preventDefault();
    setFormError(null);
    if (!validate()) return;
    setSaving(true);
    try {
      await changePassword({
        currentPassword: draft.currentPassword,
        newPassword: draft.newPassword,
      });
      setDraft(EMPTY_PASSWORD_FORM);
      setErrors({});
      toast({ title: "Password updated", variant: "success" });
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Couldn't update your password.",
      );
    } finally {
      setSaving(false);
    }
  }

  function handleCancel() {
    setDraft(EMPTY_PASSWORD_FORM);
    setErrors({});
    setFormError(null);
  }

  async function handleToggleTwoFactor() {
    const next = twoFactor === "enabled" ? "disabled" : "enabled";
    setSavingTwoFactor(true);
    try {
      const saved = await setTwoFactorStatus(next);
      setTwoFactor(saved);
      toast({
        title:
          saved === "enabled"
            ? "Two-factor authentication enabled"
            : "Two-factor authentication disabled",
        variant: saved === "enabled" ? "success" : "warning",
      });
    } catch (err) {
      toast({
        title: "Couldn't update two-factor authentication",
        description: err instanceof Error ? err.message : undefined,
        variant: "error",
      });
    } finally {
      setSavingTwoFactor(false);
    }
  }

  async function handleSignOutSession(id: string) {
    setSigningOutId(id);
    try {
      await signOutSession(id);
      setSessions((prev) => prev.filter((s) => s.id !== id));
      toast({ title: "Session signed out", variant: "success" });
    } catch (err) {
      toast({
        title: "Couldn't sign out that session",
        description: err instanceof Error ? err.message : undefined,
        variant: "error",
      });
    } finally {
      setSigningOutId(null);
    }
  }

  async function handleSignOutAllOthers() {
    setSigningOutAll(true);
    try {
      await signOutAllOtherSessions();
      setSessions((prev) => prev.filter((s) => s.isCurrentDevice));
      toast({ title: "Signed out of all other sessions", variant: "success" });
    } catch (err) {
      toast({
        title: "Couldn't sign out other sessions",
        description: err instanceof Error ? err.message : undefined,
        variant: "error",
      });
    } finally {
      setSigningOutAll(false);
    }
  }

  async function handleDeleteAccount(confirmation: string) {
    await deleteAccount(confirmation);
    toast({
      title: "Account deletion requested",
      description: "This is a mock action — no account was actually deleted.",
      variant: "warning",
    });
  }

  const otherSessionsCount = sessions.filter((s) => !s.isCurrentDevice).length;

  return (
    <div>
      <PageHeader
        title="Security"
        description="Manage your password, two-factor authentication, and sessions."
      />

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
            <SettingsRow label="Current password" stacked>
              <Input
                type="password"
                autoComplete="current-password"
                value={draft.currentPassword}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, currentPassword: e.target.value }))
                }
                aria-invalid={!!errors.currentPassword}
                aria-describedby={
                  errors.currentPassword ? "current-password-error" : undefined
                }
                className="max-w-sm"
              />
              {errors.currentPassword && (
                <p id="current-password-error" role="alert" className="mt-1.5 text-sm text-destructive">
                  {errors.currentPassword}
                </p>
              )}
            </SettingsRow>

            <SettingsRow label="New password" stacked>
              <Input
                type="password"
                autoComplete="new-password"
                value={draft.newPassword}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, newPassword: e.target.value }))
                }
                aria-invalid={!!errors.newPassword}
                aria-describedby={
                  errors.newPassword ? "new-password-error" : undefined
                }
                className="max-w-sm"
              />
              <div className="max-w-sm">
                <PasswordStrengthMeter password={draft.newPassword} />
              </div>
              {errors.newPassword && (
                <p id="new-password-error" role="alert" className="mt-1.5 text-sm text-destructive">
                  {errors.newPassword}
                </p>
              )}
            </SettingsRow>

            <SettingsRow label="Confirm new password" stacked>
              <Input
                type="password"
                autoComplete="new-password"
                value={draft.confirmPassword}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, confirmPassword: e.target.value }))
                }
                aria-invalid={!!errors.confirmPassword}
                aria-describedby={
                  errors.confirmPassword ? "confirm-password-error" : undefined
                }
                className="max-w-sm"
              />
              {errors.confirmPassword && (
                <p id="confirm-password-error" role="alert" className="mt-1.5 text-sm text-destructive">
                  {errors.confirmPassword}
                </p>
              )}
            </SettingsRow>
          </SettingsSection>

          <UnsavedChangesBar
            visible={isDirty}
            saving={saving}
            onCancel={handleCancel}
            onSave={() => handleSave()}
          />
        </form>

        <SettingsSection
          title="Two-factor authentication"
          description="Add an extra layer of security to your account."
        >
          <SettingsRow
            label="Authenticator app"
            helperText={
              twoFactor === "enabled"
                ? "Two-factor authentication is protecting your account."
                : "Not enabled. We recommend turning this on."
            }
          >
            <div className="flex items-center gap-3">
              <Badge variant={twoFactor === "enabled" ? "success" : "secondary"}>
                {twoFactor === "enabled" ? (
                  <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                ) : (
                  <ShieldOff className="h-3 w-3" aria-hidden="true" />
                )}
                {twoFactor === "enabled" ? "Enabled" : "Disabled"}
              </Badge>
              <Button
                variant={twoFactor === "enabled" ? "outline" : "default"}
                size="sm"
                loading={savingTwoFactor}
                onClick={handleToggleTwoFactor}
              >
                {twoFactor === "enabled" ? "Disable" : "Set up"}
              </Button>
            </div>
          </SettingsRow>
        </SettingsSection>

        <SettingsSection
          title="Active sessions"
          description="Devices currently signed in to your account."
          action={
            otherSessionsCount > 0 ? (
              <Button
                variant="outline"
                size="sm"
                loading={signingOutAll}
                onClick={handleSignOutAllOthers}
              >
                Sign out all other sessions
              </Button>
            ) : undefined
          }
        >
          <SessionList
            sessions={sessions}
            onSignOut={handleSignOutSession}
            signingOutId={signingOutId}
          />
        </SettingsSection>

        <DangerZone
          shopName={MOCK_BUSINESS.shopName}
          onDeleteConfirmed={handleDeleteAccount}
        />
      </div>
    </div>
  );
}
