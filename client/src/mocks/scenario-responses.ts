import { HttpResponse, delay } from "msw";
import { getScenario, SLOW_DELAY_MS } from "./scenario";

/**
 * Error bodies shaped exactly like the real backend's — see
 * server/docs/frontend-changes.md and src/entitlements's own comment
 * on FEATURE_NOT_IN_PLAN / PLAN_LIMIT_REACHED for the authoritative
 * shapes. Handlers pick one of these when the "errors" scenario is
 * active; everything else (suspended/plan-limit/trial-ending) is its
 * own dedicated scenario so it can be tested in isolation.
 */
export function validationError(fields: Record<string, string>) {
  return HttpResponse.json(
    {
      statusCode: 400,
      message: Object.values(fields),
      errors: fields,
    },
    { status: 400 },
  );
}

export function planLimitReachedError(resource: string, limit: number, used: number) {
  return HttpResponse.json(
    {
      statusCode: 403,
      message: `You've reached your plan's limit for ${resource}.`,
      code: "PLAN_LIMIT_REACHED",
      resource,
      limit,
      used,
      planExpired: false,
    },
    { status: 403 },
  );
}

export function featureNotInPlanError(feature: string) {
  return HttpResponse.json(
    {
      statusCode: 403,
      message: `This feature isn't included in your current plan.`,
      code: "FEATURE_NOT_IN_PLAN",
      feature,
      planExpired: false,
    },
    { status: 403 },
  );
}

export function accountSuspendedError() {
  return HttpResponse.json(
    { statusCode: 403, message: "Your account is suspended. Contact support.", code: "ACCOUNT_SUSPENDED" },
    { status: 403 },
  );
}

export function accountDeletedError() {
  return HttpResponse.json(
    {
      statusCode: 409,
      message: "This account has been deleted. Contact support to restore it.",
      code: "ACCOUNT_DELETED_CONTACT_SUPPORT",
    },
    { status: 409 },
  );
}

export function workspaceSuspendedError() {
  return HttpResponse.json(
    {
      statusCode: 403,
      message: "This business/family is suspended. Contact support.",
      code: "WORKSPACE_SUSPENDED",
    },
    { status: 403 },
  );
}

export function conflictError(message: string, fields?: Record<string, string>) {
  return HttpResponse.json(
    { statusCode: 409, message, ...(fields ? { errors: fields } : {}) },
    { status: 409 },
  );
}

export function rateLimitedError() {
  return HttpResponse.json(
    { statusCode: 429, message: "Too many requests. Try again shortly." },
    { status: 429 },
  );
}

export function serverError() {
  return HttpResponse.json(
    { statusCode: 500, message: "Something went wrong on our end." },
    { status: 500 },
  );
}

/** Cheap, deterministic rotation so the "errors" scenario shows a variety of failures, not the same one on every request. */
export function rotatingError(seed: string) {
  const variants = [
    () => validationError({ amount: "Amount must be a positive number." }),
    () => conflictError("This record was already changed by someone else."),
    () => rateLimitedError(),
    () => serverError(),
  ];
  let hash = 0;
  for (let i = 0; i < seed.length; i++) hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  return variants[hash % variants.length]();
}

/** Await inside a handler before responding — applies the "slow" scenario's artificial delay, a no-op otherwise. */
export async function applySlowScenario(): Promise<void> {
  if (getScenario() === "slow") {
    await delay(SLOW_DELAY_MS);
  }
}

export { getScenario };
