"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth-context";

const MOCKING_ENABLED = process.env.NEXT_PUBLIC_API_MOCKING === "enabled";

/**
 * Redirects to /login if there's no access token. The dashboard route
 * group previously had no protection at all — anyone could open
 * /dashboard and the page would just render against empty/unmocked
 * data. Client-side only (the token lives in localStorage, not a
 * cookie this can check server-side) — acceptable here since every
 * real request still needs a valid token to return anything anyway.
 *
 * Disabled entirely in mock mode: this UI phase has no real backend to
 * authenticate against, so every /dashboard URL must be reachable
 * directly (a fresh tab, a bookmarked link, a test) without logging in
 * first. The check — and the real behavior — comes back the moment
 * NEXT_PUBLIC_API_MOCKING is off.
 */
export default function AuthGuard({ children }: { children: React.ReactNode }) {
  const { accessToken } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!MOCKING_ENABLED && !accessToken) {
      router.replace("/login");
    }
  }, [accessToken, router]);

  if (!MOCKING_ENABLED && !accessToken) return null;
  return <>{children}</>;
}
