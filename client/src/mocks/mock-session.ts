/**
 * The single logged-in identity used everywhere mocking is on: the MSW
 * auth handlers return it from login/register/etc, and AuthProvider
 * seeds it directly so /dashboard is reachable without ever visiting
 * /login. Keeping one copy means the two can never drift apart.
 */
export const MOCK_ACCESS_TOKEN = "mock-access-token";

export const MOCK_AUTH_USER = {
  id: "user-1",
  email: "ramesh@example.com",
  phone: "+977-9801234567",
  fullName: "Ramesh Shrestha",
};

/**
 * Same "skip login in mock mode" convention, for the separate `/admin/*`
 * identity. `roleName` here is the DEFAULT — the scenario toolbar's
 * "view as admin role" toggle (admin-only, shown on `/admin/*`) overrides
 * it per-request via handlers-admin-auth.ts's GET /auth/me, same pattern
 * as family-role.ts's dev-only override for the family workspace.
 */
export const MOCK_ADMIN_ACCESS_TOKEN = "mock-admin-access-token";

export const MOCK_ADMIN_PROFILE = {
  id: "admin-1",
  email: "sita.admin@hisabkitab.app",
  fullName: "Sita Admin",
  roleId: "role-super-admin",
  roleName: "SUPER_ADMIN" as const,
  mfaEnabled: true,
  isActive: true,
  lastLoginAt: new Date().toISOString(),
  permissions: ["*:*"],
};
