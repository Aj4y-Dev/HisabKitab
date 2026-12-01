import Sidebar from "@/components/dashboard/sidebar";
import Topbar from "@/components/dashboard/topbar";
import WorkspaceBanners from "@/components/dashboard/workspace-banners";
import AuthGuard from "@/components/dashboard/auth-guard";
import { GuardedNavProvider } from "@/lib/guarded-navigation";

// WorkspaceProvider lives one level up (app/(auth)/layout.tsx) —
// /onboarding/create-workspace needs it too, and it's harmless to
// mount on the public auth pages that share that same route group.
export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <AuthGuard>
      <GuardedNavProvider>
        <div className="flex bg-pale-blue-grey dark:bg-dark-bg min-h-screen">
          <Sidebar />
          <div className="flex-1 flex flex-col">
            <Topbar />
            <WorkspaceBanners />
            <main className="flex-1 p-6">{children}</main>
          </div>
        </div>
      </GuardedNavProvider>
    </AuthGuard>
  );
}
