"use client";

import { useState } from "react";
import PageHeader from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { useTheme, type Theme } from "@/components/theme-provider";
import SettingsSection from "@/features/settings/components/SettingsSection";
import SettingsRow from "@/features/settings/components/SettingsRow";
import AppearanceThemeCards from "@/features/settings/components/AppearanceThemeCards";
import AccentColorPicker from "@/features/settings/components/AccentColorPicker";
import {
  applyAccentColor,
  applyDensity,
  persistAppearancePrefs,
} from "@/features/settings/appearance-apply";
import { updateAppearancePrefs } from "@/features/settings/services/appearanceService";
import { MOCK_APPEARANCE } from "@/features/settings/data";
import type {
  AppearancePrefs,
  Density,
  SidebarDefault,
} from "@/features/settings/types";

type SavingField = "accent" | "density" | "sidebar" | null;

export default function AppearanceSettingsPage() {
  const { toast } = useToast();
  const { theme, setTheme } = useTheme();
  const [prefs, setPrefs] = useState<AppearancePrefs>(MOCK_APPEARANCE);
  const [saving, setSaving] = useState<SavingField>(null);

  function handleThemeChange(next: Theme) {
    setTheme(next);
    toast({ title: "Theme updated", variant: "success" });
  }

  async function savePrefs(
    field: SavingField,
    next: AppearancePrefs,
    applyOptimistically: () => void,
    revert: () => void,
    successTitle: string,
  ) {
    const previous = prefs;
    applyOptimistically();
    setPrefs(next);
    setSaving(field);
    try {
      const saved = await updateAppearancePrefs(next);
      persistAppearancePrefs(saved);
      toast({ title: successTitle, variant: "success" });
    } catch (err) {
      setPrefs(previous);
      revert();
      toast({
        title: "Couldn't save preference",
        description: err instanceof Error ? err.message : undefined,
        variant: "error",
      });
    } finally {
      setSaving(null);
    }
  }

  function handleAccentChange(next: string) {
    const previousAccent = prefs.accentColor;
    savePrefs(
      "accent",
      { ...prefs, accentColor: next },
      () => applyAccentColor(next),
      () => applyAccentColor(previousAccent),
      "Accent color updated",
    );
  }

  function handleDensityChange(next: Density) {
    const previousDensity = prefs.density;
    savePrefs(
      "density",
      { ...prefs, density: next },
      () => applyDensity(next),
      () => applyDensity(previousDensity),
      "Density updated",
    );
  }

  function handleSidebarDefaultChange(next: SidebarDefault) {
    savePrefs(
      "sidebar",
      { ...prefs, sidebarDefault: next },
      () => {},
      () => {},
      "Sidebar preference saved",
    );
  }

  return (
    <div>
      <PageHeader
        title="Appearance"
        description="Choose how the app looks on your device."
      />

      <div className="mt-6 space-y-8 settings-stack">
        <SettingsSection title="Theme" description="Changes apply instantly.">
          <div className="p-4">
            <AppearanceThemeCards value={theme} onChange={handleThemeChange} />
          </div>
        </SettingsSection>

        <SettingsSection title="Accent color">
          <div className="p-4">
            <AccentColorPicker
              value={prefs.accentColor}
              onChange={handleAccentChange}
              disabled={saving === "accent"}
            />
          </div>
        </SettingsSection>

        <SettingsSection title="Layout">
          <SettingsRow
            label="Density"
            helperText="Comfortable adds more breathing room; compact fits more on screen."
          >
            <div className="flex gap-1.5" role="radiogroup" aria-label="Density">
              {(["comfortable", "compact"] as Density[]).map((option) => (
                <Button
                  key={option}
                  type="button"
                  role="radio"
                  aria-checked={prefs.density === option}
                  variant={prefs.density === option ? "default" : "outline"}
                  size="sm"
                  disabled={saving === "density"}
                  onClick={() => handleDensityChange(option)}
                  className="capitalize"
                >
                  {option}
                </Button>
              ))}
            </div>
          </SettingsRow>

          <SettingsRow
            label="Sidebar default"
            helperText="How the app sidebar opens next time you sign in."
          >
            <div className="flex gap-1.5" role="radiogroup" aria-label="Sidebar default">
              {(["expanded", "collapsed"] as SidebarDefault[]).map((option) => (
                <Button
                  key={option}
                  type="button"
                  role="radio"
                  aria-checked={prefs.sidebarDefault === option}
                  variant={prefs.sidebarDefault === option ? "default" : "outline"}
                  size="sm"
                  disabled={saving === "sidebar"}
                  onClick={() => handleSidebarDefaultChange(option)}
                  className="capitalize"
                >
                  {option}
                </Button>
              ))}
            </div>
          </SettingsRow>
        </SettingsSection>
      </div>
    </div>
  );
}
