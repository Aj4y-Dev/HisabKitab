"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Search, Settings, CreditCard, Bell } from "lucide-react";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { useWorkspace } from "@/lib/workspace-context";
import { BUSINESS_NAV, FAMILY_NAV } from "./nav-config";

/**
 * Cmd/Ctrl+K command palette. Phase 1 scope: jumps to any page in the
 * active workspace's nav plus the account-level pages — real
 * cross-entity search (products, customers, invoices...) lands with
 * the shared-components pass once those list endpoints' `?search=`
 * params are wired into pages, not re-implemented here.
 */
export default function GlobalSearch() {
  const router = useRouter();
  const { activeWorkspace } = useWorkspace();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setOpen((v) => !v);
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  function go(href: string) {
    setOpen(false);
    router.push(href);
  }

  const navItems = activeWorkspace
    ? activeWorkspace.type === "business"
      ? BUSINESS_NAV
      : FAMILY_NAV
    : [];

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="hidden sm:flex items-center gap-2 bg-pale-blue-grey dark:bg-dark-surface-2 rounded-lg px-3 py-2.5 w-72 border border-transparent hover:border-steel-blue/40 transition-colors text-left"
      >
        <Search size={16} className="text-steel-blue dark:text-sky-accent" />
        <span className="flex-1 text-sm text-muted-foreground dark:text-dark-muted">
          Search...
        </span>
        <kbd className="rounded border border-border bg-white px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground dark:border-dark-border dark:bg-dark-surface dark:text-dark-muted">
          ⌘K
        </kbd>
      </button>

      <CommandDialog open={open} onOpenChange={setOpen}>
        <CommandInput placeholder="Jump to a page..." />
        <CommandList>
          <CommandEmpty>No results found.</CommandEmpty>
          {activeWorkspace && navItems.length > 0 && (
            <CommandGroup heading={activeWorkspace.name}>
              {navItems.map((item) => (
                <CommandItem
                  key={item.label}
                  onSelect={() => go(item.href(activeWorkspace.id))}
                >
                  <item.icon />
                  {item.label}
                </CommandItem>
              ))}
            </CommandGroup>
          )}
          <CommandGroup heading="Account">
            <CommandItem onSelect={() => go("/dashboard/settings")}>
              <Settings />
              Settings
            </CommandItem>
            <CommandItem onSelect={() => go("/dashboard/settings/billing")}>
              <CreditCard />
              Billing
            </CommandItem>
            <CommandItem onSelect={() => go("/dashboard/notifications")}>
              <Bell />
              Notifications
            </CommandItem>
          </CommandGroup>
        </CommandList>
      </CommandDialog>
    </>
  );
}
