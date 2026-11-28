import { mockRequest } from "./mockRequest";
import type { NotificationChannel, NotificationEventKey } from "../types";

/**
 * TODO(api): PATCH /api/account/notifications
 * Request body: { event: NotificationEventKey; channel: NotificationChannel;
 *   enabled: boolean }.
 * Response: 200 with the full updated NotificationMatrix.
 * Errors: 400 if attempting to disable the securityAlerts row (server
 *   should enforce this too, not just the UI), 401 unauthenticated.
 */
export function updateNotificationPreference(
  event: NotificationEventKey,
  channel: NotificationChannel,
  enabled: boolean,
): Promise<void> {
  void event;
  void channel;
  void enabled;
  return mockRequest(undefined, { failRate: 0.1, delay: 400 });
}
