import Sidebar from "@/components/dashboard/sidebar";
import Topbar from "@/components/dashboard/topbar";
import WorkspaceBanners from "@/components/dashboard/workspace-banners";
import AuthGuard from "@/components/dashboard/auth-guard";
import SkipLink from "@/components/ui/skip-link";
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
        <SkipLink />
        <div className="flex bg-pale-blue-grey dark:bg-dark-bg min-h-screen">
          <Sidebar />
          <div className="flex-1 flex flex-col min-w-0">
            <Topbar />
            <WorkspaceBanners />
            <main id="main-content" className="flex-1 p-6 min-w-0">{children}</main>
          </div>
        </div>
      </GuardedNavProvider>
    </AuthGuard>
  );
}
