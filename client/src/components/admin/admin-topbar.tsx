"use client";

import { Sun, Moon } from "lucide-react";
import { useTheme } from "@/components/theme-provider";
import AdminMobileNav from "./admin-mobile-nav";
import EnvironmentBadge from "./environment-badge";
import AdminUserMenu from "./admin-user-menu";

export default function AdminTopbar() {
  const { resolvedTheme, toggleTheme } = useTheme();

  return (
    <header className="sticky top-0 z-10 flex h-20 items-center gap-3 border-b border-border bg-white px-4 shadow-sm dark:border-dark-border dark:bg-dark-surface sm:px-6">
      <AdminMobileNav />
      <EnvironmentBadge />

      <div className="ml-auto flex items-center gap-2 sm:gap-3">
        <button
          onClick={toggleTheme}
          className="flex h-9 w-9 items-center justify-center rounded-lg transition-colors hover:bg-pale-blue-grey dark:hover:bg-dark-surface-2"
          aria-label="Toggle theme"
        >
          {resolvedTheme === "dark" ? <Sun size={17} className="text-marigold" /> : <Moon size={17} className="text-steel-blue" />}
        </button>
        <AdminUserMenu />
      </div>
    </header>
  );
}
