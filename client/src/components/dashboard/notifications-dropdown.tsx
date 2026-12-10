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
  useNotificationsControllerList,
  useNotificationsControllerMarkAllRead,
  useNotificationsControllerMarkRead,
  useNotificationsControllerUnreadCount,
} from "@/api/generated/notifications/notifications";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import type { PaginatedNotifications, UnreadCount } from "@/api/manual-types";

function timeAgo(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

export default function NotificationsDropdown() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { data: unreadData } = useNotificationsControllerUnreadCount();
  const { data: listData } = useNotificationsControllerList();
  const markRead = useNotificationsControllerMarkRead();
  const markAllRead = useNotificationsControllerMarkAllRead();

  const unreadCount = (unreadData as unknown as UnreadCount | undefined)?.count ?? 0;
  const notifications =
    (listData as unknown as PaginatedNotifications | undefined)?.data ?? [];

  function invalidate() {
    void queryClient.invalidateQueries({ queryKey: ["/notifications"] });
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          aria-label={`Notifications${unreadCount > 0 ? `, ${unreadCount} unread` : ""}`}
          className="relative flex items-center justify-center w-9 h-9 rounded-lg hover:bg-pale-blue-grey dark:hover:bg-dark-surface-2 transition-colors"
        >
          <Bell size={17} className="text-charcoal dark:text-dark-text" />
          {unreadCount > 0 && (
            <span className="absolute top-1.5 right-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-marigold px-1 text-[10px] font-bold text-charcoal ring-2 ring-white dark:ring-dark-surface">
              {unreadCount > 9 ? "9+" : unreadCount}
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
              onClick={() => {
                markAllRead.mutate(undefined, { onSuccess: invalidate });
              }}
            >
              Mark all read
            </Button>
          )}
        </div>
        <DropdownMenuSeparator />
        {notifications.length === 0 ? (
          <p className="px-2 py-6 text-center text-sm text-muted-foreground dark:text-dark-muted">
            You&apos;re all caught up.
          </p>
        ) : (
          <div className="max-h-80 overflow-y-auto">
            {notifications.slice(0, 6).map((n) => (
              <DropdownMenuItem
                key={n.id}
                className="flex-col items-start gap-0.5 whitespace-normal"
                onClick={() => {
                  if (!n.readAt) {
                    markRead.mutate({ id: n.id }, { onSuccess: invalidate });
                  }
                }}
              >
                <div className="flex w-full items-center gap-2">
                  {!n.readAt && (
                    <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-marigold" />
                  )}
                  <span className="text-sm font-medium">{n.title}</span>
                </div>
                <p className="text-xs text-muted-foreground dark:text-dark-muted">{n.body}</p>
                <p className="text-[11px] text-muted-foreground dark:text-dark-muted">
                  {timeAgo(n.createdAt)}
                </p>
              </DropdownMenuItem>
            ))}
          </div>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => router.push("/dashboard/notifications")}>
          View all notifications
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
