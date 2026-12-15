"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAdminAuth } from "@/lib/admin-auth-context";

const MOCKING_ENABLED = process.env.NEXT_PUBLIC_API_MOCKING === "enabled";

/**
 * Same contract as components/dashboard/auth-guard.tsx, pointed at the
 * admin session — disabled entirely in mock mode so every `/admin/*`
 * route is reachable directly without logging in first, same reasoning:
 * this UI phase has no real backend to authenticate against.
 */
export default function AdminAuthGuard({ children }: { children: React.ReactNode }) {
  const { accessToken } = useAdminAuth();
  const router = useRouter();

  useEffect(() => {
    if (!MOCKING_ENABLED && !accessToken) {
      router.replace("/admin/login");
    }
  }, [accessToken, router]);

  if (!MOCKING_ENABLED && !accessToken) return null;
  return <>{children}</>;
}
