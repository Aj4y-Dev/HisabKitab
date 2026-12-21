"use client";

import { Sun, Moon } from "lucide-react";
import { useTheme } from "@/components/theme-provider";
import MobileNav from "./mobile-nav";
import GlobalSearch from "./global-search";
import WorkspaceSwitcher from "./workspace-switcher";
import NotificationsDropdown from "./notifications-dropdown";
import UserMenu from "./user-menu";
import KeyboardShortcutsDialog from "./keyboard-shortcuts-dialog";

export default function Topbar() {
  const { resolvedTheme, toggleTheme } = useTheme();

  return (
    <header className="h-20 bg-white dark:bg-dark-surface border-b border-border dark:border-dark-border flex items-center gap-3 px-4 sm:px-6 sticky top-0 z-10 shadow-sm min-w-0">
      <MobileNav />
      <WorkspaceSwitcher />
      <GlobalSearch />

      <div className="flex items-center gap-2 sm:gap-3 ml-auto shrink-0">
        <button
          onClick={toggleTheme}
          className="flex items-center justify-center w-9 h-9 rounded-lg hover:bg-pale-blue-grey dark:hover:bg-dark-surface-2 transition-colors"
          aria-label="Toggle theme"
        >
          {resolvedTheme === "dark" ? (
            <Sun size={17} className="text-marigold" />
          ) : (
            <Moon size={17} className="text-steel-blue" />
          )}
        </button>
        <NotificationsDropdown />
        <UserMenu />
      </div>
      <KeyboardShortcutsDialog />
    </header>
  );
}
