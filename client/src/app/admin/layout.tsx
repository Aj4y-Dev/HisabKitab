import { AdminAuthProvider } from "@/lib/admin-auth-context";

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
