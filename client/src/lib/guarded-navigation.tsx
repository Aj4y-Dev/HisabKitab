"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import ConfirmDialog from "@/components/ui/confirm-dialog";

interface GuardedNavContextValue {
  isDirty: boolean;
  setDirty: (value: boolean) => void;
  /** Navigates immediately if clean, or prompts Leave/Stay if dirty. */
  requestNavigation: (href: string) => void;
}

const GuardedNavContext = createContext<GuardedNavContextValue | null>(null);

/**
 * Lets a dirty form (via useUnsavedChanges) block in-app navigation
 * triggered through GuardedLink (sidebar / settings sub-nav), prompting
 * Leave/Stay instead of silently discarding changes. Mounted once around
 * the dashboard shell.
 */
export function GuardedNavProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [isDirty, setIsDirty] = useState(false);
  const [pendingHref, setPendingHref] = useState<string | null>(null);

  const requestNavigation = useCallback(
    (href: string) => {
      if (isDirty) {
        setPendingHref(href);
      } else {
        router.push(href);
      }
    },
    [isDirty, router],
  );

  return (
    <GuardedNavContext.Provider
      value={{ isDirty, setDirty: setIsDirty, requestNavigation }}
    >
      {children}
      <ConfirmDialog
        open={!!pendingHref}
        onClose={() => setPendingHref(null)}
        onConfirm={() => {
          if (pendingHref) {
            setIsDirty(false);
            router.push(pendingHref);
          }
        }}
        title="Leave without saving?"
        message="You have unsaved changes. If you leave this page now, they'll be lost."
        confirmLabel="Leave"
        cancelLabel="Stay"
        variant="warning"
      />
    </GuardedNavContext.Provider>
  );
}

export function useGuardedNav() {
  const ctx = useContext(GuardedNavContext);
  if (!ctx) {
    throw new Error("useGuardedNav must be used inside GuardedNavProvider");
  }
  return ctx;
}

/**
 * Registers a form's dirty state with the guard so GuardedLink (sidebar
 * nav, etc.) prompts before navigating away, and also blocks a hard
 * tab-close/refresh via `beforeunload` — pass `form.formState.isDirty`
 * from react-hook-form, or any other boolean. Clears itself on unmount so
 * a saved/discarded form doesn't keep blocking navigation.
 */
export function useUnsavedChangesGuard(isDirty: boolean) {
  const { setDirty } = useGuardedNav();

  useEffect(() => {
    setDirty(isDirty);
    return () => setDirty(false);
  }, [isDirty, setDirty]);

  useEffect(() => {
    if (!isDirty) return;
    function handleBeforeUnload(e: BeforeUnloadEvent) {
      e.preventDefault();
    }
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [isDirty]);
}
