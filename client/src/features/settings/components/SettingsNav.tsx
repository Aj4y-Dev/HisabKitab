"use client";

import GuardedLink from "@/components/guarded-link";
import { usePathname } from "next/navigation";
import { SETTINGS_NAV_GROUPS } from "../constants";

/**
 * Grouped settings sub-nav. Renders as a left-hand list on desktop and a
 * horizontally scrollable tab bar on mobile. Highlights the active route
 * with a subtle surface background + left accent bar (not a filled block).
 */
export default function SettingsNav() {
  const pathname = usePathname();

  return (
    <nav aria-label="Settings" className="w-full md:w-[220px] md:shrink-0 lg:w-[240px]">
      {/* Mobile: horizontal scrollable tab bar */}
      <div className="flex gap-1 overflow-x-auto pb-2 md:hidden">
        {SETTINGS_NAV_GROUPS.flatMap((group) => group.items).map((item) => {
          const isActive = pathname === item.href;
          const Icon = item.icon;
          return (
            <GuardedLink
              key={item.href}
              href={item.href}
              aria-current={isActive ? "page" : undefined}
              className={`flex shrink-0 items-center gap-1.5 rounded-md px-3 py-2 text-sm font-medium transition-colors ${
                isActive
                  ? "bg-muted text-foreground"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground"
              }`}
            >
              <Icon className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
              {item.label}
            </GuardedLink>
          );
        })}
      </div>

      {/* Desktop: grouped vertical list */}
      <div className="hidden md:block">
        {SETTINGS_NAV_GROUPS.map((group) => (
          <div key={group.label} className="mb-6">
            <p className="mb-1.5 px-2.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              {group.label}
            </p>
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const isActive = pathname === item.href;
                const Icon = item.icon;
                return (
                  <GuardedLink
                    key={item.href}
                    href={item.href}
                    aria-current={isActive ? "page" : undefined}
                    className={`relative flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm transition-colors ${
                      isActive
                        ? "bg-muted font-medium text-foreground"
                        : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"
                    }`}
                  >
                    {isActive && (
                      <span className="absolute left-0 top-1/2 h-4 w-0.5 -translate-y-1/2 rounded-full bg-primary" />
                    )}
                    <Icon
                      className="h-4 w-4 shrink-0 text-muted-foreground"
                      strokeWidth={2}
                      aria-hidden="true"
                    />
                    {item.label}
                  </GuardedLink>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </nav>
  );
}
