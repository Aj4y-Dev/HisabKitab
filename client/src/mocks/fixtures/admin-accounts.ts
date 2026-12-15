/**
 * Seed data for the admin panel's Accounts list/detail (Phase 2). Lives
 * next to fixtures/nepali.ts rather than inside handlers-admin-accounts.ts
 * so the handler file stays focused on request/response wiring.
 */
import { generateUniqueNames, randomPhone, daysAgoIso, daysFromNowIso, pick } from "./nepali";
import type { AdminAccountDetail, AccountStatus } from "@/api/admin-types";

const PLAN_NAMES = ["Free", "Basic", "Pro", "Enterprise"] as const;
const ACCOUNT_COUNT = 24;

function emailFromName(name: string, index: number): string {
  const slug = name.toLowerCase().replace(/\s+/g, ".");
  return `${slug}${index}@example.com`;
}

function seedOneAccount(name: string, index: number): AdminAccountDetail {
  const createdAt = daysAgoIso(5 + Math.floor(Math.random() * 360));
  const planName = pick(PLAN_NAMES);
  const businessCount = Math.random() < 0.7 ? 1 : 0;
  const familyCount = Math.random() < 0.3 ? 1 : 0;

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
    workspaces: {
      businesses:
        businessCount > 0
          ? [{ id: `biz-acct-${index + 1}`, name: `${name.split(" ")[0]}'s Store`, status: status === "suspended" ? "SUSPENDED" : "ACTIVE", staffCount: 1 + Math.floor(Math.random() * 4), productCount: 10 + Math.floor(Math.random() * 90) }]
          : [],
      families:
        familyCount > 0
          ? [{ id: `fam-acct-${index + 1}`, name: `${name.split(" ")[1] ?? name} Pariwar`, status: "ACTIVE", memberCount: 2 + Math.floor(Math.random() * 4) }]
          : [],
    },
    subscription: {
      id: `sub-${index + 1}`,
      planName,
      status: planName === "Free" ? "active" : Math.random() < 0.15 ? "trial" : "active",
      billingCycle: Math.random() < 0.5 ? "monthly" : "yearly",
      startsAt: createdAt,
      expiresAt: daysFromNowIso(15 + Math.floor(Math.random() * 300)),
      events: [
        { id: `sev-${index + 1}-1`, type: "CREATED", metadata: { planName }, createdAt },
      ],
      payments:
        planName === "Free"
          ? []
          : [
              {
                id: `pay-acct-${index + 1}`,
                orderId: `ORD-${1000 + index}`,
                gatewayTxnId: `TXN-${2000 + index}`,
                accountId: `acct-${index + 1}`,
                accountEmail: emailFromName(name, index + 1),
                planName,
                gateway: Math.random() < 0.5 ? "ESEWA" : "KHALTI",
                amount: planName === "Pro" ? 2499 : planName === "Enterprise" ? 7999 : 999,
                status: "completed",
                createdAt,
                completedAt: createdAt,
              },
            ],
    },
    usage: {
      businesses: { used: businessCount, limit: planName === "Free" ? 1 : null },
      staff: { used: Math.floor(Math.random() * 5), limit: planName === "Free" ? 1 : planName === "Basic" ? 3 : null },
      products: { used: Math.floor(Math.random() * 200), limit: planName === "Free" ? 30 : null },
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
