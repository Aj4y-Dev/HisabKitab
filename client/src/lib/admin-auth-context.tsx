"use client";

import {
  createContext,
  useContext,
  useState,
  useEffect,
  type ReactNode,
} from "react";
import { customInstance } from "@/api/axios-instance";
import type { AdminProfile } from "@/api/admin-types";

const AdminAuthContext = createContext<AdminAuthContextValue | null>(null);
const TOKEN_STORAGE_KEY = "hisabkitab-admin-access-token";
const ADMIN_STORAGE_KEY = "hisabkitab-admin-profile";
const MOCKING_ENABLED = process.env.NEXT_PUBLIC_API_MOCKING === "enabled";

type AdminAuthContextValue = {
  accessToken: string | null;
  setAccessToken: (token: string | null) => void;
  admin: AdminProfile | null;
  setAdmin: (admin: AdminProfile | null) => void;
};

/**
 * Same shape/contract as lib/auth-context.tsx's AuthProvider, pointed at
 * the admin identity instead — a fully separate session (own storage
 * keys, own token) since the real backend treats admin auth as a wholly
 * distinct system (platform_admins / admin_sessions, not users /
 * account_sessions — see docs/admin-overview.md). Deliberately not
 * sharing AuthProvider's state: a browser tab could plausibly be
 * logged into both the tenant app and `/admin/*` at once with two
 * different identities.
 *
 * Mock mode auto-seeds a fake admin session (same "skip login in mock
 * mode" convention as the tenant app) so `/admin` is directly
 * reachable — but `/admin/login`, `/admin/mfa`, `/admin/mfa/setup`, and
 * `/admin/invite/[token]` must still work when visited directly, since
 * the auth flow itself needs to be testable end to end.
 */
export function AdminAuthProvider({ children }: { children: ReactNode }) {
  const [accessToken, setAccessTokenState] = useState<string | null>(null);
  const [admin, setAdminState] = useState<AdminProfile | null>(null);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    const storedToken = localStorage.getItem(TOKEN_STORAGE_KEY);
    const storedAdmin = localStorage.getItem(ADMIN_STORAGE_KEY);
    if (storedToken) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setAccessTokenState(storedToken);
    }
    if (storedAdmin) {
      try {
        setAdminState(JSON.parse(storedAdmin) as AdminProfile);
      } catch {
        // Corrupt/stale value — ignore, stays logged out.
      }
    }
    setHydrated(true);

    async function hydrate() {
      let token = storedToken;
      if (!token && MOCKING_ENABLED) {
        // Dynamic import only — keeps mock-session.ts out of a real
        // production bundle (NEXT_PUBLIC_API_MOCKING unset), same guard
        // next.config.ts backs up at build time.
        const { MOCK_ADMIN_ACCESS_TOKEN, MOCK_ADMIN_PROFILE } = await import("@/mocks/mock-session");
        token = MOCK_ADMIN_ACCESS_TOKEN;
        setAccessTokenState(token);
        if (!storedAdmin) setAdminState(MOCK_ADMIN_PROFILE);
      }
      if (!token) return;
      try {
        // Re-validate against /me and pick up a fresh profile — this is
        // also what lets the dev "view as role" toolbar work: GET /me
        // reads the toolbar's role fresh on every call (handlers-admin-
        // auth.ts), but neither the seeded mock profile nor a profile
        // cached in localStorage from a previous visit would otherwise
        // reflect that without this revalidation.
        const fresh = await customInstance<AdminProfile>({ url: "/api/admin/v1/auth/me", method: "GET" });
        setAdminState(fresh);
        localStorage.setItem(ADMIN_STORAGE_KEY, JSON.stringify(fresh));
      } catch {
        // Axios interceptor's own refresh/redirect handles an expired
        // token; nothing extra to do here.
      }
    }
    hydrate();
  }, []);

  function setAccessToken(token: string | null) {
    setAccessTokenState(token);
    if (token) localStorage.setItem(TOKEN_STORAGE_KEY, token);
    else localStorage.removeItem(TOKEN_STORAGE_KEY);
  }

  function setAdmin(next: AdminProfile | null) {
    setAdminState(next);
    if (next) localStorage.setItem(ADMIN_STORAGE_KEY, JSON.stringify(next));
    else localStorage.removeItem(ADMIN_STORAGE_KEY);
  }

  if (!hydrated) return null;

  return (
    <AdminAuthContext.Provider value={{ accessToken, setAccessToken, admin, setAdmin }}>
      {children}
    </AdminAuthContext.Provider>
  );
}

export function useAdminAuth() {
  const ctx = useContext(AdminAuthContext);
  if (!ctx) throw new Error("useAdminAuth must be used inside AdminAuthProvider");
  return ctx;
}
