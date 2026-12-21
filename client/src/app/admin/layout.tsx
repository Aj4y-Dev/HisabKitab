import type { Metadata } from "next";
import { AdminAuthProvider } from "@/lib/admin-auth-context";

// Explicit here too (not just inherited from the root layout's own
// deny-by-default) — internal tooling, never indexed, and its own title
// suffix so it reads as "Admin" rather than the tenant app in a browser tab.
export const metadata: Metadata = {
  // `absolute` (not just `default`) — otherwise the root layout's own
  // "%s | HisabKitab" template still wraps this one's fallback, doubling
  // up into "HisabKitab Admin | HisabKitab" for any admin route that
  // doesn't set its own deeper title.
  title: { template: "%s | HisabKitab Admin", default: "HisabKitab Admin", absolute: "HisabKitab Admin" },
  robots: { index: false, follow: false },
};

/**
 * Wraps every `/admin/*` route — public (login/mfa/invite) and
 * authenticated (dashboard shell) alike — with the separate admin
 * identity context. The root layout's own AuthProvider (tenant) still
 * wraps this too; it's simply unused here, since admin pages read
 * useAdminAuth() instead of useAuth().
 */
export default function AdminRootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <AdminAuthProvider>{children}</AdminAuthProvider>;
}
