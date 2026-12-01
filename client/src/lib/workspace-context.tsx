"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";

export type WorkspaceType = "business" | "family";

export type ActiveWorkspace = {
  type: WorkspaceType;
  id: string;
  name: string;
};

type WorkspaceContextValue = {
  activeWorkspace: ActiveWorkspace | null;
  setActiveWorkspace: (workspace: ActiveWorkspace) => void;
  clearActiveWorkspace: () => void;
};

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);
const STORAGE_KEY = "hisabkitab-active-workspace";

/**
 * Which business/family the shell is currently "in" — set whenever a
 * `/dashboard/b/[id]` or `/dashboard/f/[id]` route mounts (see
 * useSyncActiveWorkspace below), read by the Sidebar (which nav to
 * render) and the header's workspace switcher (what to show as
 * selected). Persisted so account-level pages (Settings, Billing —
 * reached via the user menu, not the workspace sidebar) still know
 * which workspace's nav to keep showing in the sidebar.
 */
export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const [activeWorkspace, setActiveWorkspaceState] =
    useState<ActiveWorkspace | null>(null);

  useEffect(() => {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      try {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setActiveWorkspaceState(JSON.parse(stored) as ActiveWorkspace);
      } catch {
        // Corrupt value — ignore, stays unset until a workspace route sets it.
      }
    }
  }, []);

  const setActiveWorkspace = useCallback((workspace: ActiveWorkspace) => {
    setActiveWorkspaceState(workspace);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(workspace));
  }, []);

  const clearActiveWorkspace = useCallback(() => {
    setActiveWorkspaceState(null);
    localStorage.removeItem(STORAGE_KEY);
  }, []);

  return (
    <WorkspaceContext.Provider
      value={{ activeWorkspace, setActiveWorkspace, clearActiveWorkspace }}
    >
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace() {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) throw new Error("useWorkspace must be used inside WorkspaceProvider");
  return ctx;
}

/**
 * Call once from each workspace-scoped layout (b/[businessId],
 * f/[familyId]) to keep the shared active-workspace state in sync with
 * the URL. Pass `enabled: false` while the id in the URL doesn't
 * resolve to a real workspace (e.g. a "Workspace not found" page) so a
 * dead id never gets written into context/localStorage as "active".
 */
export function useSyncActiveWorkspace(
  workspace: ActiveWorkspace,
  enabled = true,
) {
  const { activeWorkspace, setActiveWorkspace } = useWorkspace();

  useEffect(() => {
    if (!enabled) return;
    if (
      activeWorkspace?.type !== workspace.type ||
      activeWorkspace?.id !== workspace.id ||
      activeWorkspace?.name !== workspace.name
    ) {
      setActiveWorkspace(workspace);
    }
    // Only the workspace's own identity should re-trigger this — not
    // activeWorkspace itself (that would re-run every time this same
    // effect just set it).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workspace.type, workspace.id, workspace.name, enabled, setActiveWorkspace]);
}
