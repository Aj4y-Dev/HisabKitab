"use client";

import GuardedLink from "@/components/guarded-link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  LayoutDashboard,
  Package,
  ShoppingCart,
  BookOpen,
  Truck,
  BarChart3,
  Settings,
  LogOut,
  Menu,
  Loader2,
  BellRing,
  Wallet,
  Barcode,
  Summary,
  Users,
  Warehouse,
} from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { loadStoredAppearancePrefs } from "@/features/settings/appearance-apply";

const navItems = [
  { name: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
  { name: "Today's Summary", href: "/dashboard/today-summary", icon: Summary },
  { name: "Inventory", href: "/dashboard/inventory", icon: Package },
  { name: "Bikri (Sales)", href: "/dashboard/sales", icon: ShoppingCart },
  { name: "Khata", href: "/dashboard/khata", icon: BookOpen },
  { name: "Purchases", href: "/dashboard/purchases", icon: Truck },
  { name: "Suppliers", href: "/dashboard/suppliers", icon: Warehouse },
  { name: "Expenses", href: "/dashboard/expenses", icon: Wallet },
  { name: "Customers", href: "/dashboard/customers", icon: Users },
  { name: "Reports", href: "/dashboard/reports", icon: BarChart3 },
  { name: "Reminders", href: "/dashboard/reminders", icon: BellRing },
  { name: "Barcodes", href: "/dashboard/barcodes", icon: Barcode },
];

export default function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const { accessToken, setAccessToken } = useAuth();
  const [collapsed, setCollapsed] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    const prefs = loadStoredAppearancePrefs();
    if (prefs?.sidebarDefault === "collapsed") {
      // Reads the persisted preference post-mount (localStorage isn't
      // available during SSR) to set the sidebar's initial collapsed state.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setCollapsed(true);
    }
  }, []);

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await apiFetch("/auth/logout", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      });
    } catch {
      // Even if the request fails (e.g. token already expired),
      // still clear local state and redirect — logout should never
      // trap the user on a broken session.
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
      {/* Logo + hamburger toggle */}
      <div className="h-20 flex items-center justify-between px-4 border-b border-border dark:border-dark-border">
        <div
          className={`flex items-center gap-2 overflow-hidden ${
            collapsed ? "w-0" : "w-auto"
          }`}
        >
          <BookOpen
            size={22}
            className="text-navy dark:text-marigold shrink-0"
          />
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

      {/* Nav links */}
      <nav className="flex-1 px-3 py-6 space-y-1">
        {navItems.map((item) => {
          const isActive = pathname === item.href;
          const Icon = item.icon;
          return (
            <GuardedLink
              key={item.href}
              href={item.href}
              title={collapsed ? item.name : undefined}
              className={`relative flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                collapsed ? "justify-center" : ""
              } ${
                isActive
                  ? "bg-pale-blue-grey dark:bg-dark-surface-2 text-navy dark:text-marigold"
                  : "text-charcoal/70 dark:text-dark-muted hover:bg-pale-blue-grey/60 dark:hover:bg-dark-surface-2 hover:text-navy dark:hover:text-dark-text"
              }`}
            >
              {isActive && (
                <span className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-6 bg-marigold rounded-r-full" />
              )}
              <Icon
                size={18}
                className={`shrink-0 ${
                  isActive
                    ? "text-steel-blue dark:text-marigold"
                    : "text-charcoal/50 dark:text-dark-muted"
                }`}
              />
              {!collapsed && item.name}
            </GuardedLink>
          );
        })}
      </nav>

      {/* Bottom section */}
      <div className="px-3 py-4 border-t border-border dark:border-dark-border space-y-1">
        <GuardedLink
          href="/dashboard/settings"
          title={collapsed ? "Settings" : undefined}
          aria-current={pathname.startsWith("/dashboard/settings") ? "page" : undefined}
          className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
            collapsed ? "justify-center" : ""
          } ${
            pathname.startsWith("/dashboard/settings")
              ? "bg-pale-blue-grey dark:bg-dark-surface-2 text-navy dark:text-marigold"
              : "text-charcoal/70 dark:text-dark-muted hover:bg-pale-blue-grey/60 dark:hover:bg-dark-surface-2 hover:text-navy dark:hover:text-dark-text"
          }`}
        >
          <Settings
            size={18}
            className={`shrink-0 ${
              pathname.startsWith("/dashboard/settings")
                ? "text-steel-blue dark:text-marigold"
                : "text-charcoal/50 dark:text-dark-muted"
            }`}
          />
          {!collapsed && "Settings"}
        </GuardedLink>
        <button
          onClick={handleLogout}
          disabled={loggingOut}
          title={collapsed ? "Logout" : undefined}
          className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-charcoal/70 dark:text-dark-muted hover:bg-red-50 dark:hover:bg-red-500/10 hover:text-red-600 dark:hover:text-red-400 transition-colors disabled:opacity-60 disabled:cursor-not-allowed ${
            collapsed ? "justify-center" : ""
          }`}
        >
          {loggingOut ? (
            <Loader2
              size={18}
              className="text-charcoal/50 dark:text-dark-muted shrink-0 animate-spin"
            />
          ) : (
            <LogOut
              size={18}
              className="text-charcoal/50 dark:text-dark-muted shrink-0"
            />
          )}
          {!collapsed && (loggingOut ? "Logging out..." : "Logout")}
        </button>
      </div>
    </aside>
  );
}
