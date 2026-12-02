"use client";

import {
  createContext,
  useContext,
  useState,
  useEffect,
  type ReactNode,
} from "react";

/**
 * The backend's own /auth/login, /auth/register, etc. responses don't
 * have declared Swagger response types (see
 * client/docs/backend-gaps.md), so orval generates `void` for them —
 * this is the real shape, typed by hand to match
 * AuthService.login/register/etc.'s actual return value.
 */
export type AuthUser = {
  id: string;
  email: string | null;
  phone: string | null;
  fullName: string | null;
};

type AuthContextValue = {
  accessToken: string | null;
  setAccessToken: (token: string | null) => void;
  user: AuthUser | null;
  setUser: (user: AuthUser | null) => void;
};

const AuthContext = createContext<AuthContextValue | null>(null);
const TOKEN_STORAGE_KEY = "hisabkitab-access-token";
const USER_STORAGE_KEY = "hisabkitab-user";
const MOCKING_ENABLED = process.env.NEXT_PUBLIC_API_MOCKING === "enabled";

export function AuthProvider({ children }: { children: ReactNode }) {
  const [accessToken, setAccessTokenState] = useState<string | null>(null);
  const [user, setUserState] = useState<AuthUser | null>(null);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    const storedToken = localStorage.getItem(TOKEN_STORAGE_KEY);
    const storedUser = localStorage.getItem(USER_STORAGE_KEY);
    // Reading localStorage must happen post-mount (SSR has no access to it),
    // and this gates the "hydrated" flag below to avoid flashing a logged-out state.
    if (storedToken) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setAccessTokenState(storedToken);
    }
    if (storedUser) {
      try {
        setUserState(JSON.parse(storedUser) as AuthUser);
      } catch {
        // Corrupt/stale value — ignore, stays logged out of profile display.
      }
    }
    setHydrated(true);

    if (!storedToken && MOCKING_ENABLED) {
      // Dynamically imported, never statically — this is the only
      // place in the app that references the mock session, and it must
      // stay reachable only through a build-time-false branch so a real
      // production build (NEXT_PUBLIC_API_MOCKING unset) excludes
      // mock-session.ts from the bundle entirely. See next.config.ts
      // for the build-time guard that backs this up.
      import("@/mocks/mock-session").then(({ MOCK_ACCESS_TOKEN, MOCK_AUTH_USER }) => {
        setAccessTokenState(MOCK_ACCESS_TOKEN);
        if (!storedUser) setUserState(MOCK_AUTH_USER);
      });
    }
  }, []);

  function setAccessToken(token: string | null) {
    setAccessTokenState(token);
    if (token) {
      localStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  }

  function setUser(next: AuthUser | null) {
    setUserState(next);
    if (next) {
      localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(next));
    } else {
      localStorage.removeItem(USER_STORAGE_KEY);
    }
  }

  if (!hydrated) return null;

  return (
    <AuthContext.Provider
      value={{ accessToken, setAccessToken, user, setUser }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
