/**
 * Response shapes for backend routes that don't declare a Swagger
 * response type (orval generates `void` for these — see
 * client/docs/backend-gaps.md "Missing @ApiResponse types"). Every
 * shape here is verified against server/docs/frontend-changes.md /
 * backend-overview.md, not guessed. Cast a hook's `data` through these
 * where the generated type is `void`/`unknown`.
 */

export interface Notification {
  id: string;
  workspaceType: "BUSINESS" | "FAMILY" | null;
  workspaceId: string | null;
  eventType: string;
  title: string;
  body: string;
  channel: "IN_APP";
  readAt: string | null;
  createdAt: string;
}

export interface PaginatedNotifications {
  data: Notification[];
  meta: { page: number; limit: number; total: number };
}

export interface UnreadCount {
  count: number;
}

export interface SubscriptionMe {
  plan: { id: string; type: string; name: string };
  status: "active" | "trial" | "expired" | "cancelled";
  billingCycle: "monthly" | "yearly";
  startsAt: string;
  expiresAt: string;
  usage: Record<string, { used: number; limit: number | null }>;
}

export interface AuthSession {
  accessToken: string;
  user: { id: string; email: string | null; phone: string | null; fullName: string | null };
}

export interface ApiMessage {
  message: string;
}
