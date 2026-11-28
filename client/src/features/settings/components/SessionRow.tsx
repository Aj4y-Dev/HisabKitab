import { Laptop, Smartphone } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { SecuritySession } from "../types";

interface SessionRowProps {
  session: SecuritySession;
  onSignOut: (id: string) => void;
  signingOut?: boolean;
}

export default function SessionRow({
  session,
  onSignOut,
  signingOut = false,
}: SessionRowProps) {
  const DeviceIcon = session.device.toLowerCase().includes("iphone") ||
    session.device.toLowerCase().includes("android")
    ? Smartphone
    : Laptop;

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border p-4 last:border-0">
      <div className="flex items-center gap-3 min-w-0">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-muted">
          <DeviceIcon className="h-4 w-4 text-muted-foreground" strokeWidth={2} aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <p className="text-sm font-medium text-foreground">
              {session.device} · {session.browser}
            </p>
            {session.isCurrentDevice && (
              <Badge variant="secondary">This device</Badge>
            )}
          </div>
          <p className="mt-0.5 truncate text-sm text-muted-foreground">
            {session.location} · {session.lastActive}
          </p>
        </div>
      </div>
      {!session.isCurrentDevice && (
        <Button
          variant="outline"
          size="sm"
          loading={signingOut}
          onClick={() => onSignOut(session.id)}
        >
          Sign out
        </Button>
      )}
    </div>
  );
}
