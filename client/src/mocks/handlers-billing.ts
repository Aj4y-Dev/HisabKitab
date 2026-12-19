/**
 * Billing — Phase 8. `POST /subscription/checkout` and
 * `POST /subscription/payments/:id/check-status` are real endpoints
 * (server's CheckoutController) whose response Swagger leaves untyped —
 * the shapes here are this mock's own target contract for them (gap #33).
 * `GET /subscription/payments` (history) and `POST /subscription/downgrade`
 * (schedule a plan change for period end, no payment involved) have no
 * real endpoint at all yet — same gap.
 *
 * A created payment starts "pending" and resolves itself (see
 * `resolvePaymentStatus`) the next time anything reads it, once 5s have
 * elapsed since creation — simulates "the gateway called our webhook a
 * few seconds after redirect" without needing a real timer/webhook. The
 * "payment-pending" scenario holds it pending forever (webhook never
 * arrives — e.g. user closed the tab); "payment-failed" resolves it to
 * failed instead of completed; "gateway-unavailable" fails the initial
 * checkout call itself (502/503-class failure), before any payment row
 * even exists.
 */
import { http, HttpResponse } from "msw";
import { TENANT_API_BASE } from "./api-base";
import type { RequestHandler } from "msw";
import { getScenario } from "./scenario";
import { applySlowScenario, rotatingError } from "./scenario-responses";
import { loadJSON, debouncedSave, BILLING_KEY } from "./mock-db";
import { PLANS } from "./handlers";
import type {
  PaymentHistoryEntry,
  PaginatedPayments,
  CheckoutResponse,
  CheckStatusResponse,
  ScheduledDowngrade,
  PaymentGateway,
} from "@/api/manual-types";

interface BillingState {
  payments: PaymentHistoryEntry[];
  scheduledDowngrade: ScheduledDowngrade | null;
}

function daysAgoIso(days: number): string {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
}

function buildSeededPayments(): PaymentHistoryEntry[] {
  return [
    {
      id: "pay-1", orderId: "ORD-20260817-7421", planId: "plan-basic", planName: "Basic",
      billingCycle: "monthly", gateway: "ESEWA", amount: 999, status: "completed", failureReason: null,
      createdAt: daysAgoIso(120), completedAt: daysAgoIso(120),
    },
    {
      id: "pay-2", orderId: "ORD-20260917-3390", planId: "plan-pro", planName: "Pro",
      billingCycle: "monthly", gateway: "KHALTI", amount: 2499, status: "completed", failureReason: null,
      createdAt: daysAgoIso(90), completedAt: daysAgoIso(90),
    },
    {
      id: "pay-3", orderId: "ORD-20261017-5512", planId: "plan-pro", planName: "Pro",
      billingCycle: "monthly", gateway: "ESEWA", amount: 2499, status: "failed",
      failureReason: "Insufficient balance in eSewa wallet.",
      createdAt: daysAgoIso(60), completedAt: null,
    },
    {
      id: "pay-4", orderId: "ORD-20261117-9087", planId: "plan-pro", planName: "Pro",
      billingCycle: "monthly", gateway: "KHALTI", amount: 2499, status: "completed", failureReason: null,
      createdAt: daysAgoIso(30), completedAt: daysAgoIso(30),
    },
    {
      id: "pay-5", orderId: "ORD-20261217-2208", planId: "plan-pro", planName: "Pro",
      billingCycle: "monthly", gateway: "KHALTI", amount: 2499, status: "completed", failureReason: null,
      createdAt: daysAgoIso(1), completedAt: daysAgoIso(1),
    },
  ];
}

const persisted = loadJSON<BillingState>(BILLING_KEY);
const state: BillingState = persisted ?? { payments: buildSeededPayments(), scheduledDowngrade: null };
const scheduleSave = debouncedSave(BILLING_KEY, () => state);

let seq = state.payments.length + 1;
function nextPaymentId(): string {
  return `pay-${Date.now()}-${seq++}`;
}
function nextOrderId(): string {
  return `ORD-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}-${Math.floor(1000 + Math.random() * 9000)}`;
}

/** Mirrors handlers.ts's subscription/me "which plan type is the mock account currently on" logic, kept in sync by hand (no shared export to avoid a circular import). */
function currentPlanTypeForScenario(): "free" | "basic" | "pro" {
  const scenario = getScenario();
  if (scenario === "plan-limit" || scenario === "trial-ending") return "free";
  if (scenario === "usage-high") return "basic";
  if (scenario === "scheduled-downgrade") return "pro";
  return "pro";
}

/** Resolves a still-"pending" row once enough mock time has "passed" — see file header. Mutates in place and persists on change. */
function resolvePaymentStatus(payment: PaymentHistoryEntry): PaymentHistoryEntry {
  if (payment.status !== "pending") return payment;
  const scenario = getScenario();
  if (scenario === "payment-pending") return payment;
  const elapsedMs = Date.now() - new Date(payment.createdAt).getTime();
  if (elapsedMs < 5000) return payment;
  if (scenario === "payment-failed") {
    payment.status = "failed";
    payment.failureReason = "Payment was declined by the gateway.";
  } else {
    payment.status = "completed";
    payment.completedAt = new Date().toISOString();
  }
  scheduleSave();
  return payment;
}

/** Read by handlers.ts's GET /subscription/me — the downgrade a real checkout/downgrade call scheduled, if any. */
export function getScheduledDowngrade(): ScheduledDowngrade | null {
  return state.scheduledDowngrade;
}

export function billingHandlers(): RequestHandler[] {
  return [
    http.post(`${TENANT_API_BASE}/subscription/checkout`, async ({ request }) => {
      await applySlowScenario();
      const scenario = getScenario();
      if (scenario === "gateway-unavailable") {
        return HttpResponse.json(
          { statusCode: 503, message: "The payment gateway is temporarily unavailable. Try again shortly." },
          { status: 503 },
        );
      }
      if (scenario === "errors") return rotatingError("checkout");

      const body = (await request.json().catch(() => ({}))) as {
        planId?: string;
        billingCycle?: "monthly" | "yearly";
        gateway?: PaymentGateway;
      };
      if (!body.planId || !body.billingCycle || !body.gateway) {
        return HttpResponse.json(
          { statusCode: 400, message: "planId, billingCycle, and gateway are required.", errors: { planId: "Required" } },
          { status: 400 },
        );
      }
      const plan = PLANS.find((p) => p.id === body.planId);
      const amount = plan ? (body.billingCycle === "yearly" ? plan.priceYearly : plan.priceMonthly) : 0;

      const payment: PaymentHistoryEntry = {
        id: nextPaymentId(),
        orderId: nextOrderId(),
        planId: body.planId,
        planName: plan?.name ?? body.planId,
        billingCycle: body.billingCycle,
        gateway: body.gateway,
        amount,
        status: "pending",
        failureReason: null,
        createdAt: new Date().toISOString(),
        completedAt: null,
      };
      state.payments.unshift(payment);
      scheduleSave();

      const currentType = currentPlanTypeForScenario();
      const currentPlanName = PLANS.find((p) => p.type === currentType)?.name ?? "your current plan";
      const upgradeWarning =
        currentType !== "free" && plan && plan.type !== currentType
          ? `Your remaining 12 days of ${currentPlanName} will not carry over.`
          : null;

      const response: CheckoutResponse = {
        paymentId: payment.id,
        orderId: payment.orderId,
        redirectUrl: `/billing/checkout-redirect?orderId=${encodeURIComponent(payment.orderId)}&paymentId=${payment.id}&gateway=${body.gateway}`,
        upgradeWarning,
      };
      return HttpResponse.json(response, { status: 201 });
    }),

    http.post(`${TENANT_API_BASE}/subscription/payments/:id/check-status`, async ({ params }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return rotatingError("check-status");
      const payment = state.payments.find((p) => p.id === params.id);
      if (!payment) return HttpResponse.json({ statusCode: 404, message: "Payment not found" }, { status: 404 });
      const resolved = resolvePaymentStatus(payment);
      const plan = resolved.status === "completed" ? PLANS.find((p) => p.id === resolved.planId) : null;
      const response: CheckStatusResponse = {
        status: resolved.status,
        plan: plan ? { id: plan.id, type: plan.type, name: plan.name } : null,
      };
      return HttpResponse.json(response);
    }),

    http.get(`${TENANT_API_BASE}/subscription/payments`, async ({ request }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return rotatingError("payments-list");
      const url = new URL(request.url);
      const page = Math.max(1, Number(url.searchParams.get("page") ?? 1) || 1);
      const limit = Math.max(1, Number(url.searchParams.get("limit") ?? 10) || 10);

      const sorted = [...state.payments].sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      );
      const pageItems = sorted.slice((page - 1) * limit, (page - 1) * limit + limit).map(resolvePaymentStatus);
      const response: PaginatedPayments = { data: pageItems, meta: { page, limit, total: sorted.length } };
      return HttpResponse.json(response);
    }),

    http.get(`${TENANT_API_BASE}/subscription/payments/:id`, async ({ params }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return rotatingError("payment-one");
      const payment = state.payments.find((p) => p.id === params.id);
      if (!payment) return HttpResponse.json({ statusCode: 404, message: "Payment not found" }, { status: 404 });
      return HttpResponse.json(resolvePaymentStatus(payment));
    }),

    http.post(`${TENANT_API_BASE}/subscription/downgrade`, async ({ request }) => {
      await applySlowScenario();
      if (getScenario() === "errors") return rotatingError("downgrade");
      const body = (await request.json().catch(() => ({}))) as { planId?: string; billingCycle?: "monthly" | "yearly" };
      const plan = PLANS.find((p) => p.id === body.planId);
      if (!plan) return HttpResponse.json({ statusCode: 404, message: "Plan not found" }, { status: 404 });

      const effectiveAt = new Date(Date.now() + 15 * 24 * 60 * 60 * 1000).toISOString();
      state.scheduledDowngrade = {
        planId: plan.id,
        planType: plan.type as ScheduledDowngrade["planType"],
        planName: plan.name,
        billingCycle: body.billingCycle ?? "monthly",
        effectiveAt,
      };
      scheduleSave();
      return HttpResponse.json({
        message: `You'll move to ${plan.name} on ${new Date(effectiveAt).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })}.`,
        scheduledDowngrade: state.scheduledDowngrade,
      });
    }),

    http.post(`${TENANT_API_BASE}/subscription/downgrade/cancel`, async () => {
      await applySlowScenario();
      state.scheduledDowngrade = null;
      scheduleSave();
      return HttpResponse.json({ message: "Scheduled downgrade cancelled. You'll stay on your current plan." });
    }),
  ];
}
