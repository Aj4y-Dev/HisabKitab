"use client";

import { useEffect } from "react";
import { useGuardedNav } from "@/lib/guarded-navigation";

/**
 * Compares a draft value against its last-saved baseline, warns the
 * browser before a hard reload / tab close while there are unsaved edits,
 * and reports its dirty state into GuardedNavContext so in-app navigation
 * via GuardedLink (sidebar / settings sub-nav) prompts Leave/Stay instead
 * of silently discarding changes.
 */
export function useUnsavedChanges<T>(draft: T, baseline: T) {
  const isDirty = JSON.stringify(draft) !== JSON.stringify(baseline);
  const { setDirty } = useGuardedNav();

  useEffect(() => {
    setDirty(isDirty);
    return () => setDirty(false);
  }, [isDirty, setDirty]);

  useEffect(() => {
    if (!isDirty) return;
    function handleBeforeUnload(e: BeforeUnloadEvent) {
      e.preventDefault();
      e.returnValue = "";
    }
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [isDirty]);

  return { isDirty };
}
