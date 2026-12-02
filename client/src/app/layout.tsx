import type { Metadata } from "next";
import { Geist } from "next/font/google";
import "@/styles/globals.css";
import { AuthProvider } from "@/lib/auth-context";
import { ToastProvider } from "@/components/ui/toast";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ThemeProvider, NO_FLASH_THEME_SCRIPT } from "@/components/theme-provider";
import { QueryProvider } from "@/lib/query-provider";
import AppearanceBootstrap from "@/features/settings/components/AppearanceBootstrap";
import ScenarioToolbarGate from "@/mocks/scenario-toolbar-gate";
import MockGate from "@/mocks/mock-gate";

export const metadata: Metadata = {
  title: "HisabKitab",
  description: "Business Management System",
};

const geist = Geist({ subsets: ["latin"] });

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" data-scroll-behavior="smooth" suppressHydrationWarning>
      <head>
        {/* Applies the persisted/default theme class before first paint —
            see ThemeProvider's own comment on why this can't just live
            in a useEffect. */}
        <script dangerouslySetInnerHTML={{ __html: NO_FLASH_THEME_SCRIPT }} />
      </head>
      <body className={geist.className} suppressHydrationWarning>
        <AppearanceBootstrap />
        <ThemeProvider>
          <AuthProvider>
            <QueryProvider>
              <TooltipProvider>
                <ToastProvider>
                  <MockGate>{children}</MockGate>
                  <ScenarioToolbarGate />
                </ToastProvider>
              </TooltipProvider>
            </QueryProvider>
          </AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
