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
