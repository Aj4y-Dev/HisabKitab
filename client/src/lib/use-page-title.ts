"use client";

import { useEffect } from "react";

/**
 * Sets the browser tab title for client-rendered routes. Most of this app's
 * leaf pages are "use client" (they hold state/hooks), so they can't export
 * Next's `metadata` the way a server component page can — and several
 * titles genuinely need runtime data anyway (a product name, a workspace
 * name) that isn't known at build/server-render time regardless. Pass just
 * the page-specific part; it's suffixed to match the root layout's title
 * template ("%s | HisabKitab" / admin's "%s | HisabKitab Admin").
 *
 * Skips the update while `title` is empty/undefined so a page can wait on
 * async data (e.g. a product's name) before writing a real title, rather
 * than flashing a placeholder.
 */
export function usePageTitle(title: string | null | undefined, suffix = "HisabKitab"): void {
  useEffect(() => {
    if (!title) return;
    const previous = document.title;
    document.title = `${title} | ${suffix}`;
    return () => {
      document.title = previous;
    };
  }, [title, suffix]);
}
