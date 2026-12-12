/**
 * Dev-only "view as" toggle for the family workspace's privacy rules —
 * separate from scenario.ts's business-side scenarios (orthogonal concern,
 * only meaningful on /dashboard/f/* pages). Backed by localStorage, same
 * reload-on-change pattern as the scenario toolbar.
 *
 * The three roles map to specific seeded members (see fixtures/family-seed.ts)
 * so "view as adult" / "view as child" consistently become the same person
 * across a session rather than a random one each time.
 */
export const FAMILY_VIEW_ROLES = ["admin", "adult", "child"] as const;
export type FamilyViewRole = (typeof FAMILY_VIEW_ROLES)[number];

export const FAMILY_VIEW_ROLE_LABELS: Record<FamilyViewRole, string> = {
  admin: "Admin (default)",
  adult: "View as adult member",
  child: "View as child",
};

const STORAGE_KEY = "hisabkitab-family-view-role";
const DEFAULT_ROLE: FamilyViewRole = "admin";

export function getFamilyViewRole(): FamilyViewRole {
  if (typeof window === "undefined") return DEFAULT_ROLE;
  const stored = window.localStorage.getItem(STORAGE_KEY);
  return (FAMILY_VIEW_ROLES as readonly string[]).includes(stored ?? "") ? (stored as FamilyViewRole) : DEFAULT_ROLE;
}

export function setFamilyViewRole(role: FamilyViewRole): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(STORAGE_KEY, role);
}
