/**
 * Carries a plan picked on the Pricing page (while signed out) through
 * registration + onboarding, so the first dashboard view can offer to
 * finish the upgrade. Plain localStorage, not auth-context state — it
 * has to survive the hard navigations between /register,
 * /onboarding/create-workspace, and /dashboard/*.
 */
const STORAGE_KEY = "hisabkitab-pending-upgrade";

export interface PendingUpgrade {
  planSlug: string;
  cycle: "monthly" | "yearly";
}

export function setPendingUpgrade(upgrade: PendingUpgrade): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(upgrade));
}

export function getPendingUpgrade(): PendingUpgrade | null {
  if (typeof window === "undefined") return null;
  const raw = window.localStorage.getItem(STORAGE_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<PendingUpgrade>;
    if (!parsed.planSlug) return null;
    return {
      planSlug: parsed.planSlug,
      cycle: parsed.cycle === "yearly" ? "yearly" : "monthly",
    };
  } catch {
    return null;
  }
}

export function clearPendingUpgrade(): void {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(STORAGE_KEY);
}
