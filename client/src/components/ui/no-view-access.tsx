"use client";

import { Lock } from "lucide-react";

/**
 * Shown in place of a page's content when the current staff member has no
 * `view` permission on its resource. The mock, unlike the real backend's
 * `PermissionGuard` (docs/backend-gaps.md gap #3), doesn't 403 these routes
 * server-side — this is the client-side equivalent so direct URL
 * navigation (not just the hidden sidebar link) degrades safely instead of
 * leaking data.
 */
export default function NoViewAccess({ resource }: { resource: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border py-16 text-center dark:border-dark-border">
      <Lock size={24} className="text-muted-foreground" />
      <p className="text-sm font-semibold text-charcoal dark:text-dark-text">You don&apos;t have access to {resource}</p>
      <p className="max-w-xs text-xs text-muted-foreground">Ask the business owner if you need this.</p>
    </div>
  );
}
