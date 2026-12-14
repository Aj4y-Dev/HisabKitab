"use client";

import { Bell } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import {
  useNotificationsControllerMarkAllRead,
  useNotificationsControllerMarkRead,
} from "@/api/generated/notifications/notifications";
import { useNotificationsList, useUnreadCount } from "@/features/notifications/hooks";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { notificationCategory, isSecurityNotification, notificationHref } from "@/features/notifications/categories";
import { NOTIFICATION_TYPE_ICON } from "@/features/notifications/icons";
import type { PaginatedNotifications, UnreadCount, Notification } from "@/api/manual-types";

function timeAgo(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

function isToday(iso: string): boolean {
  const d = new Date(iso);
  const now = new Date();
  return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate();
}

function NotificationRow({ n, onClick }: { n: Notification; onClick: () => void }) {
  const Icon = NOTIFICATION_TYPE_ICON[notificationCategory(n.eventType)];
  const security = isSecurityNotification(n.eventType);
  return (
    <DropdownMenuItem className="flex-col items-start gap-0.5 whitespace-normal" onClick={onClick}>
      <div className="flex w-full items-start gap-2">
        {!n.readAt && <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-marigold" />}
        <Icon size={14} className={`mt-0.5 shrink-0 ${security ? "text-red-500 dark:text-red-400" : "text-steel-blue dark:text-sky-accent"}`} />
        <span className="text-sm font-medium">{n.title}</span>
      </div>
      <p className="pl-[22px] text-xs text-muted-foreground dark:text-dark-muted">{n.body}</p>
      <p className="pl-[22px] text-[11px] text-muted-foreground dark:text-dark-muted">{timeAgo(n.createdAt)}</p>
    </DropdownMenuItem>
  );
}

export default function NotificationsDropdown() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { data: unreadData } = useUnreadCount();
  const { data: listData } = useNotificationsList(8);
  const markRead = useNotificationsControllerMarkRead();
  const markAllRead = useNotificationsControllerMarkAllRead();

  const unreadCount = (unreadData as unknown as UnreadCount | undefined)?.count ?? 0;
  const notifications = (listData as unknown as PaginatedNotifications | undefined)?.data ?? [];
  const today = notifications.filter((n) => isToday(n.createdAt));
  const earlier = notifications.filter((n) => !isToday(n.createdAt));

  function invalidate() {
    void queryClient.invalidateQueries({ queryKey: ["/notifications"] });
  }

  function handleClick(n: Notification) {
    if (!n.readAt) markRead.mutate({ id: n.id }, { onSuccess: invalidate });
    router.push(notificationHref(n));
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          aria-label={`Notifications${unreadCount > 0 ? `, ${unreadCount > 99 ? "99+" : unreadCount} unread` : ""}`}
          className="relative flex items-center justify-center w-9 h-9 rounded-lg hover:bg-pale-blue-grey dark:hover:bg-dark-surface-2 transition-colors"
        >
          <Bell size={17} className="text-charcoal dark:text-dark-text" />
          {unreadCount > 0 && (
            <span className="absolute top-1 right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-marigold px-1 text-[10px] font-bold text-charcoal ring-2 ring-white dark:ring-dark-surface">
              {unreadCount > 99 ? "99+" : unreadCount}
            </span>
          )}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80">
        <div className="flex items-center justify-between px-2 py-1.5">
          <DropdownMenuLabel className="p-0">Notifications</DropdownMenuLabel>
          {unreadCount > 0 && (
            <Button
              variant="ghost"
              size="sm"
              className="h-auto px-2 py-1 text-xs"
              onClick={() => markAllRead.mutate(undefined, { onSuccess: invalidate })}
            >
              Mark all read
            </Button>
          )}
        </div>
        <DropdownMenuSeparator />
        {notifications.length === 0 ? (
          <p className="px-2 py-6 text-center text-sm text-muted-foreground dark:text-dark-muted">You&apos;re all caught up.</p>
        ) : (
          <div className="max-h-96 overflow-y-auto">
            {today.length > 0 && (
              <>
                <p className="px-2 pb-1 pt-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Today</p>
                {today.map((n) => <NotificationRow key={n.id} n={n} onClick={() => handleClick(n)} />)}
              </>
            )}
            {earlier.length > 0 && (
              <>
                <p className="px-2 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Earlier</p>
                {earlier.map((n) => <NotificationRow key={n.id} n={n} onClick={() => handleClick(n)} />)}
              </>
            )}
          </div>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => router.push("/dashboard/notifications")}>View all notifications</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
