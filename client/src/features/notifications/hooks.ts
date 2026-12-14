"use client";

import {
  useNotificationsControllerList,
  useNotificationsControllerUnreadCount,
} from "@/api/generated/notifications/notifications";

const MOCKING_ENABLED = process.env.NEXT_PUBLIC_API_MOCKING === "enabled";
/** Phase 8 spec D: "Refetch on window focus and every 60s in mock mode." */
const REFRESH_CONFIG = { refetchOnWindowFocus: true, refetchInterval: MOCKING_ENABLED ? 60_000 : false } as const;

export function useNotificationsList(limit = 100) {
  return useNotificationsControllerList({ limit }, { query: REFRESH_CONFIG });
}

export function useUnreadCount() {
  return useNotificationsControllerUnreadCount({ query: REFRESH_CONFIG });
}
