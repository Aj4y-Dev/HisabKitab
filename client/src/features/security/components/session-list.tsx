"use client";

import { Laptop, Smartphone } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { AccountSessionRow } from "@/api/manual-types";

function timeAgo(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 1) return "Active now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

function SessionRow({
  session,
  onRevoke,
  revoking,
}: {
  session: AccountSessionRow;
  onRevoke: (id: string) => void;
  revoking: boolean;
}) {
  const DeviceIcon = /iphone|android|mobile/i.test(session.device ?? "") ? Smartphone : Laptop;
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border p-4 last:border-0 dark:border-dark-border">
      <div className="flex min-w-0 items-center gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-muted">
          <DeviceIcon className="h-4 w-4 text-muted-foreground" strokeWidth={2} aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <p className="text-sm font-medium text-charcoal dark:text-dark-text">{session.device ?? "Unknown device"}</p>
            {session.isCurrent && <Badge variant="secondary">This device</Badge>}
          </div>
          <p className="mt-0.5 truncate text-sm text-muted-foreground">
            {session.ipAddress ?? "Unknown IP"} · {timeAgo(session.lastActiveAt)}
          </p>
        </div>
      </div>
      {!session.isCurrent && (
        <Button variant="outline" size="sm" loading={revoking} onClick={() => onRevoke(session.id)}>
          Sign out
        </Button>
      )}
    </div>
  );
}

export default function SessionList({
  sessions,
  onRevoke,
  revokingId,
}: {
  sessions: AccountSessionRow[];
  onRevoke: (id: string) => void;
  revokingId?: string | null;
}) {
  return (
    <div>
      {sessions.map((s) => (
        <SessionRow key={s.id} session={s} onRevoke={onRevoke} revoking={revokingId === s.id} />
      ))}
    </div>
  );
}
