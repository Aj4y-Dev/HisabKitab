/**
 * Seed data for Workspaces, Subscriptions, and Payments (Phase 3) — all
 * three derived from the already-seeded Accounts list so ids/emails/
 * plans line up everywhere (an account's owned business, its
 * subscription, and its payments all agree with what the Accounts page
 * shows). This is the single generator for all three; nothing else
 * invents workspace/subscription/payment data.
 */
import { pick, daysAgoIso, daysFromNowIso } from "./nepali";
import type {
  AdminAccountDetail,
  AdminBusinessDetail,
  AdminFamilyDetail,
  AdminSubscriptionDetail,
  AdminSubscriptionEvent,
  AdminPaymentDetail,
  AdminPaymentEvent,
} from "@/api/admin-types";

const PLAN_PRICE: Record<string, number> = { Free: 0, Basic: 999, Pro: 2499, Enterprise: 7999 };

export interface AdminBillingSeed {
  businesses: AdminBusinessDetail[];
  families: AdminFamilyDetail[];
  subscriptions: AdminSubscriptionDetail[];
  payments: AdminPaymentDetail[];
}

function buildPaymentEvents(status: AdminPaymentDetail["status"], createdAt: string): AdminPaymentEvent[] {
  const events: AdminPaymentEvent[] = [{ id: `pev-${createdAt}-1`, type: "CREATED", metadata: {}, createdAt }];
  if (status === "pending") return events;
  events.push({ id: `pev-${createdAt}-2`, type: "VERIFIED", metadata: {}, createdAt: daysAgoIso(-1) });
  if (status === "failed") {
    events.push({ id: `pev-${createdAt}-3`, type: "FAILED", metadata: {}, createdAt: daysAgoIso(-1) });
    return events;
  }
  if (status === "expired") {
    events.push({ id: `pev-${createdAt}-3`, type: "EXPIRED", metadata: {}, createdAt: daysAgoIso(-1) });
    return events;
  }
  events.push({ id: `pev-${createdAt}-3`, type: "COMPLETED", metadata: {}, createdAt: daysAgoIso(-1) });
  if (status === "refunded") {
    events.push({ id: `pev-${createdAt}-4`, type: "REFUNDED", metadata: {}, createdAt: daysAgoIso(-2) });
  }
  return events;
}

export function seedAdminBilling(accounts: AdminAccountDetail[]): AdminBillingSeed {
  const businesses: AdminBusinessDetail[] = [];
  const families: AdminFamilyDetail[] = [];
  const subscriptions: AdminSubscriptionDetail[] = [];
  const payments: AdminPaymentDetail[] = [];

  accounts.forEach((acct, i) => {
    const deletedCascade = acct.status === "deleted";
    const hasBusiness = deletedCascade || Math.random() < 0.7;
    const hasFamily = !deletedCascade && Math.random() < 0.3;

    if (hasBusiness) {
      const suspendedFromAccount = acct.status === "suspended";
      businesses.push({
        id: `biz-acct-${i + 1}`,
        name: `${acct.fullName.split(" ")[0]}'s Store`,
        ownerAccountId: acct.id,
        ownerEmail: acct.email,
        planName: acct.planName,
        status: deletedCascade || suspendedFromAccount ? "SUSPENDED" : "ACTIVE",
        staffCount: 1 + Math.floor(Math.random() * 4),
        productCount: 10 + Math.floor(Math.random() * 90),
        createdAt: acct.createdAt,
        suspendedAt: deletedCascade ? acct.deletedAt : suspendedFromAccount ? acct.suspendedAt : null,
        suspendedReason: deletedCascade ? "Owner account was deleted." : suspendedFromAccount ? acct.suspendedReason : null,
        suspendedBy: deletedCascade ? "SYSTEM" : suspendedFromAccount ? acct.suspendedBy : null,
        suspendedReasonCode: deletedCascade ? "ACCOUNT_DELETED" : null,
        invoiceCount: 20 + Math.floor(Math.random() * 400),
        customerCount: 5 + Math.floor(Math.random() * 80),
        supplierCount: Math.floor(Math.random() * 15),
      });
    }

    if (hasFamily) {
      families.push({
        id: `fam-acct-${i + 1}`,
        name: `${acct.fullName.split(" ")[1] ?? acct.fullName} Pariwar`,
        ownerAccountId: acct.id,
        ownerEmail: acct.email,
        planName: acct.planName,
        status: "ACTIVE",
        memberCount: 2 + Math.floor(Math.random() * 4),
        createdAt: acct.createdAt,
        suspendedAt: null,
        suspendedReason: null,
        suspendedBy: null,
        suspendedReasonCode: null,
        billCount: 5 + Math.floor(Math.random() * 30),
        savingsGoalCount: Math.floor(Math.random() * 5),
      });
    }

    // --- Subscription (every account has exactly one) ---
    const billingCycle: "monthly" | "yearly" = Math.random() < 0.5 ? "monthly" : "yearly";
    const events: AdminSubscriptionEvent[] = [{ id: `sev-${i + 1}-1`, type: "CREATED", metadata: { planName: acct.planName }, createdAt: acct.createdAt }];
    let pendingDowngrade: AdminSubscriptionDetail["pendingDowngrade"] = null;

    if (i === 7 && acct.planName !== "Free") {
      pendingDowngrade = { planName: "Basic", effectiveAt: daysFromNowIso(10) };
      events.push({ id: `sev-${i + 1}-2`, type: "PLAN_CHANGED", metadata: { fromPlan: acct.planName, toPlan: "Basic", scheduled: true }, createdAt: daysAgoIso(2) });
    }
    if (i === 11) {
      events.push({
        id: `sev-${i + 1}-3`,
        type: "ADMIN_OVERRIDE",
        metadata: { adminName: "Sita Admin", reason: "Compensated for an extended platform outage per support ticket #991.", before: { planName: "Basic" }, after: { planName: acct.planName } },
        createdAt: daysAgoIso(5),
      });
    }

    const subStatus: AdminSubscriptionDetail["status"] = deletedCascade ? "cancelled" : acct.planName === "Free" ? "active" : i === 13 ? "trial" : "active";

    const subscription: AdminSubscriptionDetail = {
      id: `sub-${i + 1}`,
      accountId: acct.id,
      accountEmail: acct.email,
      planName: acct.planName,
      status: subStatus,
      billingCycle,
      startsAt: acct.createdAt,
      expiresAt: daysFromNowIso(15 + Math.floor(Math.random() * 300)),
      pendingDowngrade,
      events,
      payments: [], // backfilled below
    };
    subscriptions.push(subscription);

    // --- Payments (paid plans only) ---
    if (acct.planName !== "Free") {
      const amount = PLAN_PRICE[acct.planName] ?? 999;
      const statuses: AdminPaymentDetail["status"][] =
        i === 1 ? ["pending"] : i === 3 ? ["failed"] : i === 4 ? ["expired"] : i === 8 ? ["refunded"] : ["completed"];
      if (i === 0) statuses.push("completed"); // a renewal history for at least one account

      statuses.forEach((status, pIdx) => {
        const createdAt = daysAgoIso(5 + pIdx * 30);
        payments.push({
          id: `pay-acct-${i + 1}-${pIdx + 1}`,
          orderId: `ORD-${1000 + i * 10 + pIdx}`,
          gatewayTxnId: status === "pending" ? null : `TXN-${2000 + i * 10 + pIdx}`,
          subscriptionId: subscription.id,
          accountId: acct.id,
          accountEmail: acct.email,
          planName: acct.planName,
          gateway: pick(["ESEWA", "KHALTI"] as const),
          amount,
          status,
          createdAt,
          completedAt: status === "completed" || status === "refunded" ? createdAt : null,
          billingCycle,
          failureReason: status === "failed" ? "Insufficient balance in the linked wallet." : null,
          refundedAt: status === "refunded" ? daysAgoIso(2) : null,
          refundReason: status === "refunded" ? "Customer requested a refund within the 7-day window." : null,
          keptAccessAfterRefund: status === "refunded" ? false : null,
          events: buildPaymentEvents(status, createdAt),
        });
      });
    }
  });

  for (const sub of subscriptions) {
    sub.payments = payments.filter((p) => p.subscriptionId === sub.id);
  }

  return { businesses, families, subscriptions, payments };
}
