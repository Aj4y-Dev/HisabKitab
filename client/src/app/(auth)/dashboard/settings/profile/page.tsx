"use client";

import { useState, type FormEvent } from "react";
import { BadgeCheck } from "lucide-react";
import PageHeader from "@/components/ui/page-header";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/components/ui/toast";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { AlertCircle } from "lucide-react";
import SettingsSection from "@/features/settings/components/SettingsSection";
import SettingsRow from "@/features/settings/components/SettingsRow";
import UnsavedChangesBar from "@/features/settings/components/UnsavedChangesBar";
import AvatarUpload from "@/features/settings/components/AvatarUpload";
import MyWorkspacesSection from "@/features/security/components/my-workspaces-section";
import { useUnsavedChanges } from "@/features/settings/hooks/useUnsavedChanges";
import { updateProfile } from "@/features/settings/services/profileService";
import { MOCK_PROFILE } from "@/features/settings/data";
import { LANGUAGES, TIMEZONES } from "@/features/settings/constants";
import { NotWiredBadge } from "@/components/dev/not-wired-badge";
import type { Profile } from "@/features/settings/types";

export default function ProfileSettingsPage() {
  const { toast } = useToast();
  const [baseline, setBaseline] = useState<Profile>(MOCK_PROFILE);
  const [draft, setDraft] = useState<Profile>(MOCK_PROFILE);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<{ name?: string; email?: string }>({});
  const [formError, setFormError] = useState<string | null>(null);

  const { isDirty } = useUnsavedChanges(draft, baseline);

  function validate() {
    const next: typeof errors = {};
    if (!draft.name.trim()) next.name = "Full name is required.";
    if (!/^\S+@\S+\.\S+$/.test(draft.email))
      next.email = "Enter a valid email address.";
    setErrors(next);
    return Object.keys(next).length === 0;
  }

  async function handleSave(e?: FormEvent) {
    e?.preventDefault();
    setFormError(null);
    if (!validate()) return;
    setSaving(true);
    try {
      const saved = await updateProfile(draft);
      setBaseline(saved);
      toast({ title: "Profile updated", variant: "success" });
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Couldn't save your profile.",
      );
    } finally {
      setSaving(false);
    }
  }

  function handleCancel() {
    setDraft(baseline);
    setErrors({});
    setFormError(null);
  }

  return (
    <form onSubmit={handleSave}>
      <PageHeader
        title="Profile"
        description="Your personal account details."
      />

      {formError && (
        <Alert variant="destructive" className="mt-6">
          <AlertCircle />
          <AlertDescription>{formError}</AlertDescription>
        </Alert>
      )}

      <div className="mt-6 space-y-8 settings-stack">
        <SettingsSection title="Photo">
          <div className="p-4">
            <AvatarUpload
              name={draft.name}
              avatarUrl={draft.avatarUrl}
              onChange={(avatarUrl) => setDraft((d) => ({ ...d, avatarUrl }))}
            />
          </div>
        </SettingsSection>

        <SettingsSection title="Personal information">
          <SettingsRow label="Full name" stacked htmlFor="profile-name">
            <Input
              id="profile-name"
              value={draft.name}
              onChange={(e) =>
                setDraft((d) => ({ ...d, name: e.target.value }))
              }
              aria-invalid={!!errors.name}
              aria-describedby={errors.name ? "name-error" : undefined}
              className="max-w-sm"
            />
            {errors.name && (
              <p id="name-error" role="alert" className="mt-1.5 text-sm text-destructive">
                {errors.name}
              </p>
            )}
          </SettingsRow>

          <SettingsRow label="Email address" stacked htmlFor="profile-email">
            <div className="flex max-w-sm items-center gap-2">
              <Input
                id="profile-email"
                type="email"
                value={draft.email}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, email: e.target.value }))
                }
                aria-invalid={!!errors.email}
                aria-describedby={errors.email ? "email-error" : undefined}
              />
              {draft.emailVerified && (
                <Badge variant="success" className="shrink-0 gap-1">
                  <BadgeCheck className="h-3 w-3" aria-hidden="true" />
                  Verified
                </Badge>
              )}
            </div>
            <div className="mt-1.5 flex items-center gap-1.5">
              <NotWiredBadge gap="Account profile/email-change — no PATCH /auth/me or verify-email endpoint exists" />
              <p className="text-xs text-muted-foreground">Changing this doesn&apos;t send a verification email yet.</p>
            </div>
            {errors.email && (
              <p id="email-error" role="alert" className="mt-1.5 text-sm text-destructive">
                {errors.email}
              </p>
            )}
          </SettingsRow>

          <SettingsRow label="Phone number" stacked htmlFor="profile-phone">
            <Input
              id="profile-phone"
              type="tel"
              value={draft.phone}
              onChange={(e) =>
                setDraft((d) => ({ ...d, phone: e.target.value }))
              }
              className="max-w-sm"
            />
          </SettingsRow>
        </SettingsSection>

        <SettingsSection
          title="Language & region"
          description="Used for dates, numbers, and the app language."
        >
          <SettingsRow label="Language" helperText="The language used across the app.">
            <Select
              value={draft.language}
              onValueChange={(v) => setDraft((d) => ({ ...d, language: v }))}
            >
              <SelectTrigger className="w-44">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {LANGUAGES.map((lang) => (
                  <SelectItem key={lang} value={lang}>
                    {lang}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </SettingsRow>

          <SettingsRow label="Timezone" helperText="Used for timestamps on activity and reports.">
            <Select
              value={draft.timezone}
              onValueChange={(v) => setDraft((d) => ({ ...d, timezone: v }))}
            >
              <SelectTrigger className="w-56">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {TIMEZONES.map((tz) => (
                  <SelectItem key={tz.value} value={tz.value}>
                    {tz.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </SettingsRow>
        </SettingsSection>

        <MyWorkspacesSection />
      </div>

      <UnsavedChangesBar
        visible={isDirty}
        saving={saving}
        onCancel={handleCancel}
        onSave={() => handleSave()}
      />
    </form>
  );
}
