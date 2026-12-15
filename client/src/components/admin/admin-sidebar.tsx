"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ShieldCheck, Loader2, LogOut, Menu } from "lucide-react";
import { useAdminAuth } from "@/lib/admin-auth-context";
import AdminSidebarNavContent from "./sidebar-nav-content";

/** Desktop fixed sidebar — hidden below md; AdminMobileNav is the drawer equivalent, sharing sidebar-nav-content.tsx so the two never drift apart. */
export default function AdminSidebar() {
  const router = useRouter();
  const { setAccessToken, setAdmin } = useAdminAuth();
  const [collapsed, setCollapsed] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  async function handleLogout() {
    setLoggingOut(true);
    setAccessToken(null);
    setAdmin(null);
    router.push("/admin/login");
  }

  return (
    <aside
      className={`sticky top-0 hidden h-screen flex-col border-r border-border bg-white transition-all duration-200 dark:border-dark-border dark:bg-dark-surface md:flex ${
        collapsed ? "w-20" : "w-64"
      }`}
    >
      <div className="flex h-20 items-center justify-between border-b border-border px-4 dark:border-dark-border">
        <div className={`flex items-center gap-2 overflow-hidden ${collapsed ? "w-0" : "w-auto"}`}>
          <ShieldCheck size={22} className="shrink-0 text-navy dark:text-marigold" />
          {!collapsed && (
            <span className="whitespace-nowrap text-lg font-bold tracking-tight text-navy dark:text-dark-text">
              HisabKitab Admin
            </span>
          )}
        </div>
        <button
          onClick={() => setCollapsed(!collapsed)}
          className="shrink-0 rounded-lg p-2 transition-colors hover:bg-pale-blue-grey dark:hover:bg-dark-surface-2"
          aria-label="Toggle sidebar"
        >
          <Menu size={20} className="text-charcoal/70 dark:text-dark-muted" />
        </button>
      </div>

      <AdminSidebarNavContent collapsed={collapsed} />

      <div className="border-t border-border px-3 py-4 dark:border-dark-border">
        <button
          onClick={handleLogout}
          disabled={loggingOut}
          title={collapsed ? "Logout" : undefined}
          className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-charcoal/70 transition-colors hover:bg-red-50 hover:text-red-600 disabled:cursor-not-allowed disabled:opacity-60 dark:text-dark-muted dark:hover:bg-red-500/10 dark:hover:text-red-400 ${
            collapsed ? "justify-center" : ""
          }`}
        >
          {loggingOut ? <Loader2 size={18} className="shrink-0 animate-spin" /> : <LogOut size={18} className="shrink-0" />}
          {!collapsed && (loggingOut ? "Logging out..." : "Logout")}
        </button>
      </div>
    </aside>
  );
}
