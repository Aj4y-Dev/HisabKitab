"use client";

import { usePathname } from "next/navigation";
import GuardedLink from "@/components/guarded-link";
import { Settings } from "lucide-react";
import { BUSINESS_NAV, BUSINESS_SETTINGS_HREF, BUSINESS_SETTINGS_RESOURCE, FAMILY_NAV } from "./nav-config";
import { usePermissions } from "@/features/permissions/use-permissions";
import { useFamilyDashboard } from "@/features/family-dashboard/hooks";
import type { ActiveWorkspace } from "@/lib/workspace-context";

/**
 * The actual nav link list — shared between the desktop fixed sidebar
 * (sidebar.tsx) and the mobile drawer (mobile-nav.tsx), so there's one
 * place that knows which items exist and how "active" is computed.
 */
export default function SidebarNavContent({
  workspace,
  collapsed = false,
  onNavigate,
}: {
  workspace: ActiveWorkspace;
  collapsed?: boolean;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const { can, effective } = usePermissions(workspace.id);
  const allItems = workspace.type === "business" ? BUSINESS_NAV : FAMILY_NAV;
  // Only business workspaces have a permission catalog today — hide an
  // item once `effective` has loaded and the resource it needs isn't
  // granted `view`; nothing is hidden before that load resolves, since
  // `can()` fails closed and would otherwise flash every gated item away
  // on first paint.
  // Family role has no dedicated "who am I" endpoint yet (docs/backend-
  // gaps.md gap, new) — the dashboard aggregate is the one response that
  // already tells the client its own viewerRole, so it doubles as that
  // here; React Query dedupes this against the dashboard page's own call.
  const { data: dashboardData } = useFamilyDashboard(workspace.type === "family" ? workspace.id : "");
  const familyRole = dashboardData?.viewerRole;
  const items =
    workspace.type === "business"
      ? allItems.filter((item) => !item.resource || !effective || can(item.resource, "view"))
      : allItems.filter((item) => !item.familyRoles || !familyRole || item.familyRoles.includes(familyRole));
  const canViewSettings = workspace.type !== "business" || !effective || can(BUSINESS_SETTINGS_RESOURCE, "view");
  const settingsHref =
    workspace.type === "business" && canViewSettings ? BUSINESS_SETTINGS_HREF() : null;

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
    <>
      <nav aria-label="Primary" className="flex-1 px-3 py-6 space-y-1">
        {items.map((item) => {
          const href = item.href(workspace.id);
          const active =
            href === `/dashboard/${workspace.type === "business" ? "b" : "f"}/${workspace.id}`
              ? pathname === href
              : pathname.startsWith(href);
          const Icon = item.icon;
          return (
            <GuardedLink
              key={item.label}
              href={href}
              onClick={onNavigate}
              title={collapsed ? item.label : undefined}
              aria-current={active ? "page" : undefined}
              className={linkClasses(active)}
            >
              {active && (
                <span className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-6 bg-marigold rounded-r-full" />
              )}
              <Icon
                size={18}
                className={`shrink-0 ${
                  active
                    ? "text-steel-blue dark:text-marigold"
                    : "text-charcoal/50 dark:text-dark-muted"
                }`}
              />
              {!collapsed && item.label}
            </GuardedLink>
          );
        })}
      </nav>

      {settingsHref && (
        <div className="px-3 py-4 border-t border-border dark:border-dark-border">
          <GuardedLink
            href={settingsHref}
            onClick={onNavigate}
            title={collapsed ? "Business Settings" : undefined}
            aria-current={pathname.startsWith(settingsHref) ? "page" : undefined}
            className={linkClasses(pathname.startsWith(settingsHref))}
          >
            <Settings
              size={18}
              className={`shrink-0 ${
                pathname.startsWith(settingsHref)
                  ? "text-steel-blue dark:text-marigold"
                  : "text-charcoal/50 dark:text-dark-muted"
              }`}
            />
            {!collapsed && "Business Settings"}
          </GuardedLink>
        </div>
      )}
    </>
  );
}
