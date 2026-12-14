"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Search, Settings, CreditCard, Bell, History } from "lucide-react";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { customInstance } from "@/api/axios-instance";
import { useWorkspace } from "@/lib/workspace-context";
import type { SearchResults } from "@/api/manual-types";

const RECENT_SEARCHES_KEY = "hisabkitab-recent-searches";
const MAX_RECENT = 5;

function getRecentSearches(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(RECENT_SEARCHES_KEY);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}
function pushRecentSearch(q: string): void {
  if (typeof window === "undefined" || !q.trim()) return;
  const next = [q, ...getRecentSearches().filter((r) => r !== q)].slice(0, MAX_RECENT);
  window.localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(next));
}

function useDebouncedValue<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);
  return debounced;
}

/**
 * Cmd/Ctrl+K command palette. Searches within the active workspace
 * (products/customers/invoices/suppliers/purchases for a business;
 * members/bills/goals for a family) plus pages and quick actions, via
 * `GET /businesses/:id/search` / `GET /families/:id/search` (gap #35) —
 * one server-grouped response rather than client-side fuzzy-matching a
 * hardcoded nav list, so results respect family privacy (a child never
 * gets income/expense rows back) and can include real records, not just
 * page names.
 */
export default function GlobalSearch() {
  const router = useRouter();
  const { activeWorkspace } = useWorkspace();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const debouncedQuery = useDebouncedValue(query, 300);
  const [recent, setRecent] = useState<string[]>([]);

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

  useEffect(() => {
    if (open) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setRecent(getRecentSearches());
    } else {
      setQuery("");
    }
  }, [open]);

  const searchPath = activeWorkspace
    ? activeWorkspace.type === "business"
      ? `/businesses/${activeWorkspace.id}/search`
      : `/families/${activeWorkspace.id}/search`
    : null;

  const { data } = useQuery({
    queryKey: ["global-search", searchPath, debouncedQuery],
    queryFn: () => customInstance<SearchResults>({ url: searchPath!, method: "GET", params: { q: debouncedQuery } }),
    enabled: !!searchPath && debouncedQuery.trim().length > 0,
  });

  function go(href: string) {
    pushRecentSearch(query.trim());
    setOpen(false);
    router.push(href);
  }

  const hasQuery = debouncedQuery.trim().length > 0;
  const groups = data?.groups ?? [];

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="hidden sm:flex items-center gap-2 bg-pale-blue-grey dark:bg-dark-surface-2 rounded-lg px-3 py-2.5 w-72 border border-transparent hover:border-steel-blue/40 transition-colors text-left"
      >
        <Search size={16} className="text-steel-blue dark:text-sky-accent" />
        <span className="flex-1 text-sm text-muted-foreground dark:text-dark-muted">Search...</span>
        <kbd className="rounded border border-border bg-white px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground dark:border-dark-border dark:bg-dark-surface dark:text-dark-muted">
          ⌘K
        </kbd>
      </button>

      <CommandDialog open={open} onOpenChange={setOpen} shouldFilter={false}>
        <CommandInput placeholder="Search records, pages, actions..." value={query} onValueChange={setQuery} />
        <CommandList>
          {!hasQuery && recent.length > 0 && (
            <CommandGroup heading="Recent searches">
              {recent.map((r) => (
                <CommandItem key={r} value={r} onSelect={() => setQuery(r)}>
                  <History size={14} />
                  {r}
                </CommandItem>
              ))}
            </CommandGroup>
          )}

          {!hasQuery && (
            <CommandGroup heading="Account">
              <CommandItem value="settings" onSelect={() => go("/dashboard/settings")}>
                <Settings size={14} />
                Settings
              </CommandItem>
              <CommandItem value="billing" onSelect={() => go("/dashboard/settings/billing")}>
                <CreditCard size={14} />
                Billing
              </CommandItem>
              <CommandItem value="notifications" onSelect={() => go("/dashboard/notifications")}>
                <Bell size={14} />
                Notifications
              </CommandItem>
            </CommandGroup>
          )}

          {hasQuery && groups.length === 0 && <CommandEmpty>No results found.</CommandEmpty>}

          {hasQuery &&
            groups.map((group) => (
              <CommandGroup key={group.type} heading={group.label}>
                {group.items.map((item) => (
                  <CommandItem key={`${group.type}-${item.id}`} value={`${group.type}-${item.id}`} onSelect={() => go(item.href)}>
                    <span className="min-w-0 flex-1 truncate">{item.title}</span>
                    {item.subtitle && <span className="shrink-0 text-xs text-muted-foreground">{item.subtitle}</span>}
                  </CommandItem>
                ))}
              </CommandGroup>
            ))}
        </CommandList>
      </CommandDialog>
    </>
  );
}
