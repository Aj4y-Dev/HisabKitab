/**
 * Dev-only "view as role" toggle for the admin panel — separate from
 * scenario.ts's app-wide scenarios and family-role.ts's family-workspace
 * role, only meaningful on `/admin/*` pages. Same localStorage +
 * reload-on-change pattern as both.
 */
export const ADMIN_VIEW_ROLES = ["SUPER_ADMIN", "SUPPORT", "BILLING", "MODERATOR", "ANALYST"] as const;
export type AdminViewRole = (typeof ADMIN_VIEW_ROLES)[number];

export const ADMIN_VIEW_ROLE_LABELS: Record<AdminViewRole, string> = {
  SUPER_ADMIN: "Super Admin (default)",
  SUPPORT: "View as Support",
  BILLING: "View as Billing",
  MODERATOR: "View as Moderator",
  ANALYST: "View as Analyst",
};

const STORAGE_KEY = "hisabkitab-admin-view-role";
const DEFAULT_ROLE: AdminViewRole = "SUPER_ADMIN";

export function getAdminViewRole(): AdminViewRole {
  if (typeof window === "undefined") return DEFAULT_ROLE;
  const stored = window.localStorage.getItem(STORAGE_KEY);
  return (ADMIN_VIEW_ROLES as readonly string[]).includes(stored ?? "") ? (stored as AdminViewRole) : DEFAULT_ROLE;
}

export function setAdminViewRole(role: AdminViewRole): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(STORAGE_KEY, role);
}
