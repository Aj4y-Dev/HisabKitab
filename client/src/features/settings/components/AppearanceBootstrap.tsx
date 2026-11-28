"use client";

import { useEffect } from "react";
import {
  applyAccentColor,
  applyDensity,
  loadStoredAppearancePrefs,
} from "../appearance-apply";

/**
 * Applies persisted accent-color/density preferences on load, app-wide.
 * Mounted once in the root layout. Renders nothing.
 */
export default function AppearanceBootstrap() {
  useEffect(() => {
    const prefs = loadStoredAppearancePrefs();
    if (prefs?.accentColor) applyAccentColor(prefs.accentColor);
    if (prefs?.density) applyDensity(prefs.density);
  }, []);

  return null;
}
