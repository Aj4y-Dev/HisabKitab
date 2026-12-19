/**
 * Admin Payments (Phase 3) — backed by admin-billing-store.ts (see that
 * file and fixtures/admin-billing.ts for how this, Workspaces, and
 * Subscriptions all derive from the same seeded Accounts).
 *
 * "Check status" is a mock simplification: the real backend self-
 * corrects a stale PENDING row on its own GET (expireIfStale(), per
 * docs/admin-overview.md's confirmed backend reality) rather than via a
 * dedicated re-verify endpoint — here, deterministically resolving
 * PENDING -> COMPLETED on demand stands in for that so the action is
 * demonstrable without waiting on a timer.
 */
import { http, HttpResponse } from "msw";
import { ADMIN_API_BASE } from "./api-base";
import type { RequestHandler } from "msw";
import { getScenario } from "./scenario";
import { applySlowScenario, rotatingError, validationError } from "./scenario-responses";
import { getAdminPayments, persistAdminBilling } from "./admin-billing-store";
import { appendAdminAuditLog } from "./handlers-admin-audit";
import { getAdminViewRole } from "./admin-role";
import type { AdminPaymentRow, AdminPaymentDetail, AdminPaymentsListResult } from "@/api/admin-types";

function actorEmail(): string {
  return `${getAdminViewRole().toLowerCase().replace("_", "-")}@hisabkitab.app`;
}

function requireReason(body: unknown): string | null {
  const reason = (body as { reason?: string } | null)?.reason?.trim();
  if (!reason || reason.length < 10) return null;
  return reason;
}

function toRow(p: AdminPaymentDetail): AdminPaymentRow {
  return {
    id: p.id,
    orderId: p.orderId,
    gatewayTxnId: p.gatewayTxnId,
    subscriptionId: p.subscriptionId,
    accountId: p.accountId,
    accountEmail: p.accountEmail,
    planName: p.planName,
    gateway: p.gateway,
    amount: p.amount,
    status: p.status,
    createdAt: p.createdAt,
    completedAt: p.completedAt,
  };
}

export function adminPaymentsHandlers(): RequestHandler[] {
  return [
    http.get(`${ADMIN_API_BASE}/payments`, async ({ request }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return rotatingError("admin-payments-list");

      const url = new URL(request.url);
      const page = Number(url.searchParams.get("page") ?? "1");
      const limit = Number(url.searchParams.get("limit") ?? "25");
      const gateway = url.searchParams.get("gateway");
      const status = url.searchParams.get("status");
      const from = url.searchParams.get("from");
      const to = url.searchParams.get("to");
      const minAmount = url.searchParams.get("minAmount");
      const maxAmount = url.searchParams.get("maxAmount");
      const q = (url.searchParams.get("q") ?? "").toLowerCase().trim();

      let rows = getAdminPayments().map(toRow);
      if (gateway) rows = rows.filter((r) => r.gateway === gateway);
      if (status) rows = rows.filter((r) => r.status === status);
      if (from) rows = rows.filter((r) => r.createdAt >= from);
      if (to) rows = rows.filter((r) => r.createdAt <= to);
      if (minAmount) rows = rows.filter((r) => r.amount >= Number(minAmount));
      if (maxAmount) rows = rows.filter((r) => r.amount <= Number(maxAmount));
      if (q) rows = rows.filter((r) => r.orderId.toLowerCase().includes(q) || (r.gatewayTxnId ?? "").toLowerCase().includes(q));

      rows = [...rows].sort((a, b) => b.createdAt.localeCompare(a.createdAt));

      const summary = rows.reduce(
        (acc, r) => {
          if (r.status === "completed") acc.completedTotal += r.amount;
          if (r.status === "refunded") acc.refundedTotal += r.amount;
          if (r.status === "pending") acc.pendingCount += 1;
          return acc;
        },
        { completedTotal: 0, refundedTotal: 0, pendingCount: 0 },
      );

      const total = rows.length;
      const start = (page - 1) * limit;
      const result: AdminPaymentsListResult = { data: rows.slice(start, start + limit), meta: { total, page, limit }, summary };
      return HttpResponse.json(result);
    }),

    http.get(`${ADMIN_API_BASE}/payments/:id`, async ({ params }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return rotatingError("admin-payment-detail");
      const payment = getAdminPayments().find((p) => p.id === String(params.id));
      if (!payment) return HttpResponse.json({ statusCode: 404, message: "Payment not found." }, { status: 404 });
      return HttpResponse.json(payment);
    }),

    http.post(`${ADMIN_API_BASE}/payments/:id/check-status`, async ({ params }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return rotatingError("admin-payment-check-status");
      const payment = getAdminPayments().find((p) => p.id === String(params.id));
      if (!payment) return HttpResponse.json({ statusCode: 404, message: "Payment not found." }, { status: 404 });

      if (payment.status === "pending") {
        payment.status = "completed";
        payment.completedAt = new Date().toISOString();
        payment.gatewayTxnId = payment.gatewayTxnId ?? `TXN-${Date.now()}`;
        payment.events = [...payment.events, { id: `pev-check-${Date.now()}`, type: "VERIFIED", metadata: {}, createdAt: new Date().toISOString() }, { id: `pev-complete-${Date.now()}`, type: "COMPLETED", metadata: {}, createdAt: new Date().toISOString() }];
        persistAdminBilling();
        appendAdminAuditLog({ adminEmail: actorEmail(), action: "payments.check_status", targetType: "payment", targetId: payment.id, before: { status: "pending" }, after: { status: "completed" } });
      }
      return HttpResponse.json(payment);
    }),

    http.post(`${ADMIN_API_BASE}/payments/:id/mark-refunded`, async ({ params, request }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return rotatingError("admin-payment-mark-refunded");
      const payment = getAdminPayments().find((p) => p.id === String(params.id));
      if (!payment) return HttpResponse.json({ statusCode: 404, message: "Payment not found." }, { status: 404 });
      const body = (await request.json().catch(() => null)) as { reason?: string; keepAccess?: boolean } | null;
      const reason = requireReason(body);
      if (!reason) return validationError({ reason: "A reason of at least 10 characters is required." });
      if (payment.status !== "completed") {
        return validationError({ status: "Only a completed payment can be marked refunded." });
      }

      const before = { status: payment.status };
      payment.status = "refunded";
      payment.refundedAt = new Date().toISOString();
      payment.refundReason = reason;
      payment.keptAccessAfterRefund = body?.keepAccess ?? false;
      payment.events = [...payment.events, { id: `pev-refund-${Date.now()}`, type: "REFUNDED", metadata: { keepAccess: payment.keptAccessAfterRefund }, createdAt: new Date().toISOString() }];
      persistAdminBilling();
      appendAdminAuditLog({ adminEmail: actorEmail(), action: "payments.mark_refunded", targetType: "payment", targetId: payment.id, reason, before, after: { status: "refunded", keptAccessAfterRefund: payment.keptAccessAfterRefund } });
      return HttpResponse.json(payment);
    }),
  ];
}
