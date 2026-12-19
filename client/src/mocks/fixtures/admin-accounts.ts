/**
 * Seed data for the admin panel's Accounts list/detail (Phase 2). Lives
 * next to fixtures/nepali.ts rather than inside handlers-admin-accounts.ts
 * so the handler file stays focused on request/response wiring.
 *
 * `workspaces`/`subscription` below are placeholder stubs, not real
 * data — handlers-admin-accounts.ts's detail handler always overlays
 * live values from the Workspaces/Subscriptions/Payments stores
 * (fixtures/admin-billing.ts) before responding, so there's exactly one
 * place that generates those three resources rather than two drifting
 * copies.
 */
import { randomPhone, daysAgoIso, daysFromNowIso, pick, generateUniqueNames } from "./nepali";
import type { AdminAccountDetail, AccountStatus } from "@/api/admin-types";

export const PLAN_NAMES = ["Free", "Basic", "Pro", "Enterprise"] as const;
export const ACCOUNT_COUNT = 24;

export function emailFromName(name: string, index: number): string {
  const slug = name.toLowerCase().replace(/\s+/g, ".");
  return `${slug}${index}@example.com`;
}

// Indices fixtures/admin-billing.ts pins to a specific payment status or
// subscription event for demo/test purposes (pending/failed/expired/
// refunded payments, pending-downgrade, admin-override) — forced onto a
// paid plan here so those scenarios are never accidentally skipped by a
// random "Free" draw (Free accounts get no payments at all).
const FORCED_PAID_PLAN_INDICES = new Set([0, 1, 3, 4, 7, 8, 11]);

function seedOneAccount(name: string, index: number): AdminAccountDetail {
  const createdAt = daysAgoIso(5 + Math.floor(Math.random() * 360));
  const planName = FORCED_PAID_PLAN_INDICES.has(index) ? "Pro" : pick(PLAN_NAMES);

  // A handful of deliberately varied states so every toolbar/filter
  // combination on the Accounts list has at least one real row to show.
  let status: AccountStatus = "active";
  let suspendedAt: string | null = null;
  let suspendedReason: string | null = null;
  let suspendedBy: string | null = null;
  let deletedAt: string | null = null;
  let deletedReason: string | null = null;
  let deletedBy: string | null = null;
  let purgeScheduledFor: string | null = null;

  if (index === 2 || index === 9) {
    status = "suspended";
    suspendedAt = daysAgoIso(3);
    suspendedReason = "Repeated chargeback disputes reported by the payment gateway.";
    suspendedBy = "Sita Admin";
  } else if (index === 5) {
    status = "deleted";
    deletedAt = daysAgoIso(10);
    deletedReason = "Account owner requested deletion via support ticket #4821.";
    deletedBy = "Sita Admin";
    purgeScheduledFor = daysFromNowIso(20);
  }

  const lastLoginAt = index % 7 === 0 ? null : daysAgoIso(Math.floor(Math.random() * 20));

  return {
    id: `acct-${index + 1}`,
    email: emailFromName(name, index + 1),
    phone: Math.random() < 0.85 ? randomPhone() : null,
    fullName: name,
    status,
    planName,
    createdAt,
    lastLoginAt,
    emailVerified: Math.random() < 0.9,
    suspendedAt,
    suspendedReason,
    suspendedBy,
    deletedAt,
    deletedReason,
    deletedBy,
    purgeScheduledFor,
    // Placeholders — see file header comment.
    workspaces: { businesses: [], families: [] },
    subscription: {
      id: `sub-${index + 1}`,
      accountId: `acct-${index + 1}`,
      accountEmail: emailFromName(name, index + 1),
      planName,
      status: "active",
      billingCycle: "monthly",
      startsAt: createdAt,
      expiresAt: createdAt,
      pendingDowngrade: null,
      events: [],
      payments: [],
    },
    usage: {
      businesses: { used: 0, limit: planName === "Free" ? 1 : null },
      staff: { used: 0, limit: planName === "Free" ? 1 : planName === "Basic" ? 3 : null },
      products: { used: 0, limit: planName === "Free" ? 30 : null },
    },
    sessions:
      status === "active"
        ? [
            { id: `sess-${index + 1}-1`, device: pick(["Chrome on Windows", "Safari on iPhone", "Chrome on Android"] as const), ipAddress: `103.${10 + index}.${20 + index}.${index}`, lastActiveAt: daysAgoIso(0), createdAt: daysAgoIso(2) },
          ]
        : [],
    securityEvents: [
      { id: `secev-${index + 1}-1`, action: "LOGIN_SUCCESS", ipAddress: `103.${10 + index}.${20 + index}.${index}`, device: "Chrome on Windows", createdAt: lastLoginAt ?? createdAt },
      ...(status === "suspended" ? [{ id: `secev-${index + 1}-2`, action: "ACCOUNT_SUSPENDED", ipAddress: null, device: null, createdAt: suspendedAt! }] : []),
    ],
  };
}

export function seedAdminAccounts(): AdminAccountDetail[] {
  const names = generateUniqueNames(ACCOUNT_COUNT);
  return names.map((name, i) => seedOneAccount(name, i));
}
