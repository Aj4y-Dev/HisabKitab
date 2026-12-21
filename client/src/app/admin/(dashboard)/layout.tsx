import AdminAuthGuard from "@/components/admin/admin-auth-guard";
import AdminSidebar from "@/components/admin/admin-sidebar";
import AdminTopbar from "@/components/admin/admin-topbar";
import IdleTimeoutProvider from "@/components/admin/idle-timeout-provider";
import SkipLink from "@/components/ui/skip-link";

export default function AdminDashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <AdminAuthGuard>
      <IdleTimeoutProvider>
        <SkipLink />
        <div className="flex min-h-screen bg-pale-blue-grey dark:bg-dark-bg">
          <AdminSidebar />
          <div className="flex flex-1 flex-col">
            <AdminTopbar />
            <main id="main-content" className="flex-1 p-4 sm:p-6">{children}</main>
          </div>
        </div>
      </IdleTimeoutProvider>
    </AdminAuthGuard>
  );
}
