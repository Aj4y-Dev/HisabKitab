"use client";

import { Bell } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import {
  useNotificationsControllerList,
  useNotificationsControllerMarkAllRead,
  useNotificationsControllerMarkRead,
} from "@/api/generated/notifications/notifications";
import { Button } from "@/components/ui/button";
import EmptyState from "@/components/ui/empty-state";
import type { PaginatedNotifications } from "@/api/manual-types";

function timeAgo(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

export default function NotificationsPage() {
  const queryClient = useQueryClient();
  const { data: listData } = useNotificationsControllerList();
  const markRead = useNotificationsControllerMarkRead();
  const markAllRead = useNotificationsControllerMarkAllRead();

  const notifications =
    (listData as unknown as PaginatedNotifications | undefined)?.data ?? [];
  const unreadCount = notifications.filter((n) => !n.readAt).length;

  function invalidate() {
    void queryClient.invalidateQueries({ queryKey: ["/notifications"] });
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-charcoal dark:text-dark-text">
            Notifications
          </h1>
          <p className="text-sm text-muted-foreground dark:text-dark-muted">
            Alerts across every business and family workspace you belong to.
          </p>
        </div>
        {unreadCount > 0 && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => markAllRead.mutate(undefined, { onSuccess: invalidate })}
          >
            Mark all read
          </Button>
        )}
      </div>

      {notifications.length === 0 ? (
        <EmptyState
          icon={Bell}
          title="You're all caught up"
          description="New alerts about stock, payments, and your plan will show up here."
        />
      ) : (
        <ul className="flex flex-col divide-y divide-border rounded-xl border border-border dark:divide-dark-border dark:border-dark-border">
          {notifications.map((n) => (
            <li
              key={n.id}
              className="flex items-start gap-3 px-4 py-3.5 cursor-pointer hover:bg-pale-blue-grey/50 dark:hover:bg-dark-surface-2"
              onClick={() => {
                if (!n.readAt) markRead.mutate({ id: n.id }, { onSuccess: invalidate });
              }}
            >
              <span
                className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${
                  n.readAt ? "bg-transparent" : "bg-marigold"
                }`}
              />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-charcoal dark:text-dark-text">
                  {n.title}
                </p>
                <p className="text-sm text-muted-foreground dark:text-dark-muted">{n.body}</p>
              </div>
              <span className="shrink-0 text-xs text-muted-foreground dark:text-dark-muted">
                {timeAgo(n.createdAt)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
