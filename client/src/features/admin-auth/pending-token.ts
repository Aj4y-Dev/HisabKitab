/**
 * The short-lived "pending" token (real backend: 5-minute TTL, pending-
 * audience JWT, never a session) bridges /admin/login → /admin/mfa or
 * /admin/mfa/setup. sessionStorage, not the AdminAuthProvider — it's
 * explicitly not a real session yet, and shouldn't survive opening a new
 * tab.
 */
const KEY = "hisabkitab-admin-pending-token";

export function setPendingToken(token: string): void {
  if (typeof window !== "undefined") window.sessionStorage.setItem(KEY, token);
}

export function getPendingToken(): string | null {
  if (typeof window === "undefined") return null;
  return window.sessionStorage.getItem(KEY);
}

export function clearPendingToken(): void {
  if (typeof window !== "undefined") window.sessionStorage.removeItem(KEY);
}
