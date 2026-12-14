/**
 * Dev-only mock scenario switch. One global knob every MSW handler reads
 * to decide how to respond — lets the whole app be driven into an empty
 * account, a wall of errors, a suspended workspace, a plan at its limit,
 * or a near-expiry trial without touching a single page's code.
 *
 * Backed by localStorage (survives reload/HMR) and a tiny pub-sub so the
 * dev-only <ScenarioToolbar/> re-renders when another tab/the toolbar
 * itself changes it.
 */
export const SCENARIOS = [
  "normal",
  "empty",
  "errors",
  "slow",
  "suspended",
  "plan-limit",
  "trial-ending",
  "staff-view",
  "no-family-module",
  "usage-high",
  "scheduled-downgrade",
  "payment-pending",
  "payment-failed",
  "gateway-unavailable",
] as const;

export type Scenario = (typeof SCENARIOS)[number];

export const SCENARIO_LABELS: Record<Scenario, string> = {
  normal: "Normal",
  empty: "Empty account",
  errors: "Errors (400/403/409/429/500)",
  slow: "Slow responses",
  suspended: "Account/workspace suspended",
  "plan-limit": "Free plan at limit",
  "trial-ending": "Trial ending soon",
  "staff-view": "Staff view (no reports permission)",
  "no-family-module": "Plan without family module",
  "usage-high": "Usage at 90%+ of plan limit",
  "scheduled-downgrade": "Downgrade scheduled at period end",
  "payment-pending": "Payment: pending forever",
  "payment-failed": "Payment: failed",
  "gateway-unavailable": "Payment gateway unavailable (503)",
};

const STORAGE_KEY = "hisabkitab-mock-scenario";
const DEFAULT_SCENARIO: Scenario = "normal";

type Listener = (scenario: Scenario) => void;
const listeners = new Set<Listener>();

export function getScenario(): Scenario {
  if (typeof window === "undefined") return DEFAULT_SCENARIO;
  const stored = window.localStorage.getItem(STORAGE_KEY);
  return (SCENARIOS as readonly string[]).includes(stored ?? "")
    ? (stored as Scenario)
    : DEFAULT_SCENARIO;
}

export function setScenario(scenario: Scenario): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(STORAGE_KEY, scenario);
  listeners.forEach((listen) => listen(scenario));
}

export function subscribeScenario(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Artificial network delay (ms) applied by every handler when scenario is "slow". */
export const SLOW_DELAY_MS = 3000;
