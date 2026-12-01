"use client";

import { createContext, useContext, useEffect, useState } from "react";

export type Theme = "light" | "dark" | "system";
type ResolvedTheme = "light" | "dark";

interface ThemeContextType {
  /** The user's stored preference — may be "system". */
  theme: Theme;
  /** The actually-applied theme ("system" resolved to light/dark). */
  resolvedTheme: ResolvedTheme;
  setTheme: (theme: Theme) => void;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);
const STORAGE_KEY = "hisabkitab-theme";
const DEFAULT_THEME: Theme = "dark";

function getSystemTheme(): ResolvedTheme {
  return window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

/**
 * Inline script injected into <head> (see app/layout.tsx) so the `dark`
 * class lands on <html> before first paint — without this, the real
 * theme is only known after this provider's effect runs post-hydration,
 * which flashes the light palette for a frame on every dark-mode load.
 * Kept in sync with DEFAULT_THEME/STORAGE_KEY above by hand (can't
 * import a shared constant into a raw inline script string).
 */
export const NO_FLASH_THEME_SCRIPT = `(function(){try{var t=localStorage.getItem("${STORAGE_KEY}")||"${DEFAULT_THEME}";var r=t==="system"?(window.matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light"):t;if(r==="dark")document.documentElement.classList.add("dark");}catch(e){}})();`;

const DEFAULT_RESOLVED_THEME: ResolvedTheme = "dark";

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<Theme>(DEFAULT_THEME);
  const [resolvedTheme, setResolvedTheme] = useState<ResolvedTheme>(
    DEFAULT_RESOLVED_THEME,
  );
  const [mounted, setMounted] = useState(false);

  function applyResolvedTheme(next: ResolvedTheme) {
    setResolvedTheme(next);
    document.documentElement.classList.toggle("dark", next === "dark");
  }

  useEffect(() => {
    const stored = localStorage.getItem(STORAGE_KEY) as Theme | null;
    const initial = stored ?? DEFAULT_THEME;
    // Reading localStorage must happen post-mount (SSR has no access to it),
    // and this gates the "mounted" flag below to avoid a theme-flash on hydration.
    // The inline head script above already applied the right class
    // pre-paint; this just syncs React state to match.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setThemeState(initial);
    applyResolvedTheme(initial === "system" ? getSystemTheme() : initial);
    setMounted(true);
  }, []);

  useEffect(() => {
    if (theme !== "system") return;
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    function handleChange() {
      applyResolvedTheme(getSystemTheme());
    }
    media.addEventListener("change", handleChange);
    return () => media.removeEventListener("change", handleChange);
  }, [theme]);

  function setTheme(next: Theme) {
    setThemeState(next);
    localStorage.setItem(STORAGE_KEY, next);
    applyResolvedTheme(next === "system" ? getSystemTheme() : next);
  }

  function toggleTheme() {
    setTheme(resolvedTheme === "dark" ? "light" : "dark");
  }

  if (!mounted) return null;

  return (
    <ThemeContext.Provider
      value={{ theme, resolvedTheme, setTheme, toggleTheme }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useTheme must be used within ThemeProvider");
  return ctx;
}
