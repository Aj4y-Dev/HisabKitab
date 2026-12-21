"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ADMIN_NAV } from "./nav-config";
import { useAdminPermissions } from "@/features/admin-permissions/use-admin-permissions";

/**
 * Shared between the desktop sidebar and the mobile drawer. A section
 * with zero visible items for the current role renders nothing at all
 * — not just its items hidden — so a role never sees an empty "Billing"
 * heading with nothing under it.
 */
export default function AdminSidebarNavContent({
  collapsed = false,
  onNavigate,
}: {
  collapsed?: boolean;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const { canAny } = useAdminPermissions();

  function linkClasses(active: boolean) {
    return `relative flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
      collapsed ? "justify-center" : ""
    } ${
      active
        ? "bg-pale-blue-grey dark:bg-dark-surface-2 text-navy dark:text-marigold"
        : "text-charcoal/70 dark:text-dark-muted hover:bg-pale-blue-grey/60 dark:hover:bg-dark-surface-2 hover:text-navy dark:hover:text-dark-text"
    }`;
  }

  return (
    <nav aria-label="Primary" className="flex-1 overflow-y-auto px-3 py-6">
      {ADMIN_NAV.map((section) => {
        const items = section.items.filter((item) => !item.resource || canAny(item.resource));
        if (items.length === 0) return null;
        return (
          <div key={section.label} className="mb-5 last:mb-0">
            {!collapsed && (
              <p className="mb-1.5 px-3 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                {section.label}
              </p>
            )}
            <div className="space-y-1">
              {items.map((item) => {
                const active = item.href === "/admin" ? pathname === item.href : pathname.startsWith(item.href);
                const Icon = item.icon;
                return (
                  <Link
                    key={item.label}
                    href={item.href}
                    prefetch={item.prefetch}
                    onClick={onNavigate}
                    title={collapsed ? item.label : undefined}
                    aria-current={active ? "page" : undefined}
                    className={linkClasses(active)}
                  >
                    {active && (
                      <span className="absolute left-0 top-1/2 h-6 w-1 -translate-y-1/2 rounded-r-full bg-marigold" />
                    )}
                    <Icon size={18} className={`shrink-0 ${active ? "text-steel-blue dark:text-marigold" : "text-charcoal/50 dark:text-dark-muted"}`} />
                    {!collapsed && item.label}
                  </Link>
                );
              })}
            </div>
          </div>
        );
      })}
    </nav>
  );
}
