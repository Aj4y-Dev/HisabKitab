import { ACCENT_COLORS } from "./constants";
import type { AppearancePrefs, Density } from "./types";

export const APPEARANCE_STORAGE_KEY = "hisabkitab-appearance-prefs";

/** Overrides --primary/--primary-foreground/--ring app-wide via inline
 * styles on <html>, which win over the stylesheet's :root values. */
export function applyAccentColor(value: string) {
  const swatch = ACCENT_COLORS.find((c) => c.value === value);
  if (!swatch) return;
  const root = document.documentElement.style;
  root.setProperty("--primary", swatch.hex);
  root.setProperty("--primary-foreground", swatch.fg);
  root.setProperty("--ring", swatch.hex);
}

/** Sets data-density on <html>; see globals.css for the compact overrides. */
export function applyDensity(density: Density) {
  document.documentElement.setAttribute("data-density", density);
}

export function loadStoredAppearancePrefs(): Partial<AppearancePrefs> | null {
  try {
    const raw = localStorage.getItem(APPEARANCE_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function persistAppearancePrefs(prefs: AppearancePrefs) {
  try {
    localStorage.setItem(APPEARANCE_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // localStorage unavailable (private mode, quota) — preference just
    // won't persist across reloads; non-fatal.
  }
}
