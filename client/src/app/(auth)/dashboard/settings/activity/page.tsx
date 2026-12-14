"use client";

/** Page pattern: filtered, paginated event log — same shape as a business Audit Log page, scoped to the account's own security events instead of one workspace's records. */
import { useState } from "react";
import { KeyRound, LogIn, LogOut, MonitorSmartphone, ShieldAlert, XCircle } from "lucide-react";
import PageHeader from "@/components/ui/page-header";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import EmptyState from "@/components/ui/empty-state";
import { useSecurityEvents } from "@/features/security/hooks";
import type { SecurityEventAction } from "@/api/manual-types";
import type { IconComponent } from "@/types/common";

const PAGE_SIZE = 10;

const ACTION_LABEL: Record<SecurityEventAction, string> = {
  LOGIN: "Signed in",
  LOGIN_FAILED: "Failed sign-in attempt",
  LOGIN_NEW_DEVICE: "New device sign-in",
  PASSWORD_CHANGE: "Password changed",
  PASSWORD_RESET: "Password reset",
  SESSION_REVOKED: "Session revoked",
  EMAIL_CHANGE: "Email address changed",
};

const ACTION_ICON: Record<SecurityEventAction, IconComponent> = {
  LOGIN: LogIn,
  LOGIN_FAILED: XCircle,
  LOGIN_NEW_DEVICE: MonitorSmartphone,
  PASSWORD_CHANGE: KeyRound,
  PASSWORD_RESET: KeyRound,
  SESSION_REVOKED: LogOut,
  EMAIL_CHANGE: ShieldAlert,
};

function exactTime(iso: string): string {
  return new Date(iso).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" });
}

export default function ActivitySettingsPage() {
  const [page, setPage] = useState(1);
  const [action, setAction] = useState<SecurityEventAction | "all">("all");
  const { data, isLoading } = useSecurityEvents(page, PAGE_SIZE, action === "all" ? undefined : action);

  const events = data?.data ?? [];
  const total = data?.meta.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  function changeAction(next: string) {
    setAction(next as SecurityEventAction | "all");
    setPage(1);
  }

  return (
    <div>
      <PageHeader title="Activity Log" description="Security events tied to your account — sign-ins, password changes, and session activity." />

      <div className="mt-6 flex flex-col gap-4">
        <div className="flex justify-end">
          <Select value={action} onValueChange={changeAction}>
            <SelectTrigger className="w-52">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All events</SelectItem>
              {(Object.keys(ACTION_LABEL) as SecurityEventAction[]).map((a) => (
                <SelectItem key={a} value={a}>{ACTION_LABEL[a]}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {isLoading ? (
          <div className="flex flex-col gap-2">
            {[1, 2, 3].map((i) => <div key={i} className="h-14 animate-pulse rounded-lg bg-muted" />)}
          </div>
        ) : events.length === 0 ? (
          <EmptyState icon={ShieldAlert} title="No activity yet" description="Sign-ins and security events will show up here." />
        ) : (
          <ul className="flex flex-col divide-y divide-border rounded-xl border border-border dark:divide-dark-border dark:border-dark-border">
            {events.map((event) => {
              const Icon = ACTION_ICON[event.action];
              const alert = event.action === "LOGIN_FAILED" || event.action === "LOGIN_NEW_DEVICE";
              return (
                <li key={event.id} className="flex items-start gap-3 px-4 py-3.5">
                  <Icon size={16} className={`mt-0.5 shrink-0 ${alert ? "text-red-500 dark:text-red-400" : "text-steel-blue dark:text-sky-accent"}`} />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-charcoal dark:text-dark-text">{ACTION_LABEL[event.action]}</p>
                    <p className="text-xs text-muted-foreground">
                      {event.device ?? "Unknown device"}{event.ipAddress ? ` · ${event.ipAddress}` : ""}
                    </p>
                  </div>
                  <span className="shrink-0 text-xs text-muted-foreground" title={exactTime(event.createdAt)}>
                    {exactTime(event.createdAt)}
                  </span>
                </li>
              );
            })}
          </ul>
        )}

        {totalPages > 1 && (
          <div className="flex items-center justify-between text-sm">
            <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Previous</Button>
            <span className="text-muted-foreground">Page {page} of {totalPages}</span>
            <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>Next</Button>
          </div>
        )}
      </div>
    </div>
  );
}
