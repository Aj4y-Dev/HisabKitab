"use client";

import { Check } from "lucide-react";
import type { Theme } from "@/components/theme-provider";

interface AppearanceThemeCardsProps {
  value: Theme;
  onChange: (theme: Theme) => void;
}

const OPTIONS: { value: Theme; label: string }[] = [
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
  { value: "system", label: "System" },
];

function ThemePreview({ theme }: { theme: Theme }) {
  const isDark = theme === "dark";
  const isSystem = theme === "system";

  return (
    <div
      className={`h-16 w-full rounded-md border overflow-hidden flex ${
        isDark
          ? "border-dark-border bg-dark-bg"
          : "border-border bg-white"
      }`}
    >
      <div
        className={`h-full w-1/3 ${isDark ? "bg-dark-surface" : "bg-pale-blue-grey"}`}
      />
      <div className="flex-1 p-2 space-y-1.5">
        <div
          className={`h-1.5 w-3/4 rounded-full ${isDark ? "bg-dark-surface-2" : "bg-pale-blue-grey"}`}
        />
        <div
          className={`h-1.5 w-1/2 rounded-full ${isDark ? "bg-dark-surface-2" : "bg-pale-blue-grey"}`}
        />
      </div>
      {isSystem && (
        <div className="h-full w-1/2 border-l border-dark-border bg-dark-bg">
          <div className="h-full w-1/3 bg-dark-surface" />
        </div>
      )}
    </div>
  );
}

export default function AppearanceThemeCards({
  value,
  onChange,
}: AppearanceThemeCardsProps) {
  return (
    <div role="radiogroup" aria-label="Theme" className="grid grid-cols-1 gap-3 sm:grid-cols-3">
      {OPTIONS.map((option) => {
        const isActive = value === option.value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={isActive}
            onClick={() => onChange(option.value)}
            className={`relative rounded-lg border p-3 text-left transition-colors ${
              isActive
                ? "border-primary ring-1 ring-primary"
                : "border-border hover:border-primary/40"
            }`}
          >
            {isActive && (
              <span className="absolute right-2.5 top-2.5 flex h-4 w-4 items-center justify-center rounded-full bg-primary text-primary-foreground">
                <Check className="h-2.5 w-2.5" strokeWidth={3} aria-hidden="true" />
              </span>
            )}
            <ThemePreview theme={option.value} />
            <p className="mt-2 text-sm font-medium text-foreground">
              {option.label}
            </p>
          </button>
        );
      })}
    </div>
  );
}
