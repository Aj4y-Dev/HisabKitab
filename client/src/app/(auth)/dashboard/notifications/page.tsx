"use client";

/** Page pattern: filtered, paginated activity feed — tabs for read state, a type dropdown, time-grouped rows, same shape as the business Audit Log page. */
import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bell } from "lucide-react";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import EmptyState from "@/components/ui/empty-state";
import { useQueryClient } from "@tanstack/react-query";
import {
  useNotificationsControllerMarkAllRead,
  useNotificationsControllerMarkRead,
} from "@/api/generated/notifications/notifications";
import { useNotificationsList } from "@/features/notifications/hooks";
import {
  NOTIFICATION_CATEGORY_LABELS,
  notificationCategory,
  notificationHref,
  isSecurityNotification,
  type NotificationCategory,
} from "@/features/notifications/categories";
import { NOTIFICATION_TYPE_ICON } from "@/features/notifications/icons";
import type { PaginatedNotifications, Notification } from "@/api/manual-types";

const PAGE_SIZE = 15;

function timeAgo(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

function exactTime(iso: string): string {
  return new Date(iso).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" });
}

export default function NotificationsPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<"all" | "unread">("all");
  const [type, setType] = useState<NotificationCategory | "all">("all");
  const [page, setPage] = useState(1);

  const { data: listData, isLoading } = useNotificationsList(100);
  const markRead = useNotificationsControllerMarkRead();
  const markAllRead = useNotificationsControllerMarkAllRead();

  const all = (listData as unknown as PaginatedNotifications | undefined)?.data;
  const unreadTotal = all?.filter((n) => !n.readAt).length ?? 0;

  const filtered = useMemo(() => {
    return (all ?? []).filter((n) => {
      if (tab === "unread" && n.readAt) return false;
      if (type !== "all" && notificationCategory(n.eventType) !== type) return false;
      return true;
    });
  }, [all, tab, type]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const pageItems = filtered.slice((page - 1) * PAGE_SIZE, (page - 1) * PAGE_SIZE + PAGE_SIZE);

  function invalidate() {
    void queryClient.invalidateQueries({ queryKey: ["/notifications"] });
  }

  function handleRowClick(n: Notification) {
    if (!n.readAt) markRead.mutate({ id: n.id }, { onSuccess: invalidate });
    router.push(notificationHref(n));
  }

  function changeTab(next: string) {
    setTab(next as "all" | "unread");
    setPage(1);
  }
  function changeType(next: string) {
    setType(next as NotificationCategory | "all");
    setPage(1);
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-charcoal dark:text-dark-text">Notifications</h1>
          <p className="text-sm text-muted-foreground dark:text-dark-muted">Alerts across every business and family workspace you belong to.</p>
        </div>
        {unreadTotal > 0 && (
          <Button variant="outline" size="sm" onClick={() => markAllRead.mutate(undefined, { onSuccess: invalidate })}>
            Mark all read
          </Button>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs value={tab} onValueChange={changeTab}>
          <TabsList>
            <TabsTrigger value="all">All</TabsTrigger>
            <TabsTrigger value="unread">Unread{unreadTotal > 0 ? ` (${unreadTotal})` : ""}</TabsTrigger>
          </TabsList>
        </Tabs>

        <Select value={type} onValueChange={changeType}>
          <SelectTrigger className="w-44">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All types</SelectItem>
            {(Object.keys(NOTIFICATION_CATEGORY_LABELS) as NotificationCategory[]).map((c) => (
              <SelectItem key={c} value={c}>{NOTIFICATION_CATEGORY_LABELS[c]}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {isLoading ? (
        <div className="flex flex-col gap-2">
          {[1, 2, 3, 4].map((i) => <div key={i} className="h-16 animate-pulse rounded-lg bg-muted" />)}
        </div>
      ) : pageItems.length === 0 ? (
        <EmptyState
          icon={Bell}
          title={tab === "unread" ? "No unread notifications" : "You're all caught up"}
          description={tab === "unread" ? "Everything has been read." : "New alerts about stock, payments, and your plan will show up here."}
        />
      ) : (
        <ul className="flex flex-col divide-y divide-border rounded-xl border border-border dark:divide-dark-border dark:border-dark-border">
          {pageItems.map((n) => {
            const Icon = NOTIFICATION_TYPE_ICON[notificationCategory(n.eventType)];
            const security = isSecurityNotification(n.eventType);
            return (
              <li
                key={n.id}
                className={`flex items-start gap-3 px-4 py-3.5 cursor-pointer hover:bg-pale-blue-grey/50 dark:hover:bg-dark-surface-2 ${
                  security ? "border-l-2 border-l-red-400 bg-red-50/40 dark:bg-red-500/5" : ""
                }`}
                onClick={() => handleRowClick(n)}
              >
                <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${n.readAt ? "bg-transparent" : "bg-marigold"}`} />
                <Icon size={16} className={`mt-0.5 shrink-0 ${security ? "text-red-500 dark:text-red-400" : "text-steel-blue dark:text-sky-accent"}`} />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-charcoal dark:text-dark-text">{n.title}</p>
                  <p className="text-sm text-muted-foreground dark:text-dark-muted">{n.body}</p>
                  {security && (
                    <Link
                      href="/dashboard/settings/security"
                      onClick={(e) => e.stopPropagation()}
                      className="mt-1 inline-block text-xs font-medium text-red-600 underline hover:text-red-700 dark:text-red-400"
                    >
                      Wasn&apos;t you? Secure your account
                    </Link>
                  )}
                </div>
                <span className="shrink-0 text-xs text-muted-foreground dark:text-dark-muted" title={exactTime(n.createdAt)}>
                  {timeAgo(n.createdAt)}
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
  );
}
