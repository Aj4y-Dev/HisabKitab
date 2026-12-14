/**
 * Phase 8 spec D's notification type filter (security, billing, stock,
 * bills, invites, system) is derived client- and mock-side from the same
 * free-form `eventType` string the real `Notification` entity already has
 * — no backend change needed, just an agreed mapping both
 * src/mocks/handlers.ts (server-side filtering) and the notifications
 * page/dropdown (icons, the "Wasn't you?" security styling) read from
 * this one place so they can't drift apart.
 */
export type NotificationCategory = "security" | "billing" | "stock" | "bills" | "invites" | "system";

export const NOTIFICATION_CATEGORY_LABELS: Record<NotificationCategory, string> = {
  security: "Security",
  billing: "Billing",
  stock: "Stock",
  bills: "Bills",
  invites: "Invites",
  system: "System",
};

const CATEGORY_BY_EVENT_TYPE: Record<string, NotificationCategory> = {
  LOGIN_NEW_DEVICE: "security",
  PASSWORD_CHANGE: "security",
  PASSWORD_RESET: "security",
  SESSION_REVOKED: "security",
  EMAIL_CHANGE: "security",
  PAYMENT_RECEIVED: "billing",
  PAYMENT_FAILED: "billing",
  TRIAL_ENDING_REMINDER: "billing",
  PLAN_EXPIRED: "billing",
  SCHEDULED_DOWNGRADE: "billing",
  LOW_STOCK: "stock",
  OUT_OF_STOCK: "stock",
  BILL_DUE_SOON: "bills",
  BILL_OVERDUE: "bills",
  STAFF_INVITE_ACCEPTED: "invites",
  FAMILY_INVITE_ACCEPTED: "invites",
};

/** Security events get distinct "Wasn't you? Secure your account" styling — same set as the account-level activity log's SecurityEventAction. */
const SECURITY_EVENT_TYPES = new Set(["LOGIN_NEW_DEVICE", "PASSWORD_CHANGE", "PASSWORD_RESET", "SESSION_REVOKED", "EMAIL_CHANGE"]);

export function notificationCategory(eventType: string): NotificationCategory {
  return CATEGORY_BY_EVENT_TYPE[eventType] ?? "system";
}

export function isSecurityNotification(eventType: string): boolean {
  return SECURITY_EVENT_TYPES.has(eventType);
}

/** Where clicking a notification should take you — spec D's "link to the related page." */
export function notificationHref(n: {
  eventType: string;
  workspaceType: "BUSINESS" | "FAMILY" | null;
  workspaceId: string | null;
}): string {
  if (isSecurityNotification(n.eventType)) return "/dashboard/settings/security";
  if (n.eventType.startsWith("PAYMENT_") || n.eventType === "TRIAL_ENDING_REMINDER" || n.eventType === "SCHEDULED_DOWNGRADE") {
    return "/dashboard/settings/billing";
  }
  const base = n.workspaceType === "BUSINESS" ? `/dashboard/b/${n.workspaceId}` : n.workspaceType === "FAMILY" ? `/dashboard/f/${n.workspaceId}` : null;
  if (!base) return "/dashboard";
  switch (n.eventType) {
    case "LOW_STOCK":
    case "OUT_OF_STOCK":
      return `${base}/stock`;
    case "BILL_DUE_SOON":
    case "BILL_OVERDUE":
      return `${base}/bills`;
    case "STAFF_INVITE_ACCEPTED":
      return `${base}/staff`;
    case "FAMILY_INVITE_ACCEPTED":
      return `${base}/members`;
    default:
      return base;
  }
}
