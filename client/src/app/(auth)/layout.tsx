import { WorkspaceProvider } from "@/lib/workspace-context";

export default function AuthLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <WorkspaceProvider>
      <div className="min-h-screen">{children}</div>
    </WorkspaceProvider>
  );
}
