/**
 * Every MSW handler in this app matches against one of these two
 * absolute origins — never a bare wildcard path starting with a lone
 * "*". A leading "*" matches any same-origin fetch ending in that
 * suffix, including a Next.js client-side (RSC) navigation fetch to an
 * unrelated page whose own URL happens to end the same way (confirmed:
 * it's what broke the admin Workspaces detail route against the
 * tenant business-detail handler — see docs/admin-overview.md).
 * Anchoring every handler to its real API origin instead means a
 * handler can only ever match an actual request to that API, never a
 * frontend navigation.
 */
export const TENANT_API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "";
export const ADMIN_API_BASE = `${TENANT_API_BASE}/api/admin/v1`;
