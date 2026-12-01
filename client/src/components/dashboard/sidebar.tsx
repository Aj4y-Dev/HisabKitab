"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { BookOpen, Loader2, LogOut, Menu } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { useWorkspace } from "@/lib/workspace-context";
import { loadStoredAppearancePrefs } from "@/features/settings/appearance-apply";
import SidebarNavContent from "./sidebar-nav-content";

/**
 * Desktop fixed sidebar — renders the active workspace's nav (business
 * or family, see sidebar-nav-content.tsx). Hidden below md; the mobile
 * equivalent is mobile-nav.tsx's drawer, sharing the same nav content
 * component so the two never drift apart.
 */
export default function Sidebar() {
  const router = useRouter();
  const { accessToken, setAccessToken } = useAuth();
  const { activeWorkspace } = useWorkspace();
  const [collapsed, setCollapsed] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    const prefs = loadStoredAppearancePrefs();
    if (prefs?.sidebarDefault === "collapsed") {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setCollapsed(true);
    }
  }, []);

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await apiFetch("/auth/logout", {
        method: "POST",
        headers: { Authorization: `Bearer ${accessToken}` },
      });
    } catch {
      // Even if the request fails (e.g. token already expired), still
      // clear local state and redirect — logout should never trap the
      // user on a broken session.
    } finally {
      setAccessToken(null);
      router.push("/login");
    }
  }

  return (
    <aside
      className={`hidden md:flex flex-col h-screen sticky top-0 bg-white dark:bg-dark-surface border-r border-border dark:border-dark-border transition-all duration-200 ${
        collapsed ? "w-20" : "w-64"
      }`}
    >
      <div className="h-20 flex items-center justify-between px-4 border-b border-border dark:border-dark-border">
        <div
          className={`flex items-center gap-2 overflow-hidden ${collapsed ? "w-0" : "w-auto"}`}
        >
          <BookOpen size={22} className="text-navy dark:text-marigold shrink-0" />
          {!collapsed && (
            <span className="font-bold text-lg tracking-tight text-navy dark:text-dark-text whitespace-nowrap">
              HisabKitab
            </span>
          )}
        </div>
        <button
          onClick={() => setCollapsed(!collapsed)}
          className="p-2 rounded-lg hover:bg-pale-blue-grey dark:hover:bg-dark-surface-2 transition-colors shrink-0"
          aria-label="Toggle sidebar"
        >
          <Menu size={20} className="text-charcoal/70 dark:text-dark-muted" />
        </button>
      </div>

      {activeWorkspace ? (
        <SidebarNavContent workspace={activeWorkspace} collapsed={collapsed} />
      ) : (
        <div className="flex-1" />
      )}

      <div className="px-3 py-4 border-t border-border dark:border-dark-border">
        <button
          onClick={handleLogout}
          disabled={loggingOut}
          title={collapsed ? "Logout" : undefined}
          className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-charcoal/70 dark:text-dark-muted hover:bg-red-50 dark:hover:bg-red-500/10 hover:text-red-600 dark:hover:text-red-400 transition-colors disabled:opacity-60 disabled:cursor-not-allowed ${
            collapsed ? "justify-center" : ""
          }`}
        >
          {loggingOut ? (
            <Loader2 size={18} className="text-charcoal/50 dark:text-dark-muted shrink-0 animate-spin" />
          ) : (
            <LogOut size={18} className="text-charcoal/50 dark:text-dark-muted shrink-0" />
          )}
          {!collapsed && (loggingOut ? "Logging out..." : "Logout")}
        </button>
      </div>
    </aside>
  );
}
