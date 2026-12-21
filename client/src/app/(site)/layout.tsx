import type { Metadata } from "next";
import Navbar from "@/components/layout/navbar";
import Footer from "@/components/layout/footer";

// The only route group that should ever be indexed or carry Open Graph
// tags — overrides the root layout's deny-by-default robots directive.
// Per-page metadata (home, and the pricing/contact layout wrappers below)
// narrows the title/description further; this is the shared fallback.
export const metadata: Metadata = {
  robots: { index: true, follow: true },
  openGraph: {
    siteName: "HisabKitab",
    type: "website",
    locale: "en_US",
    title: "HisabKitab — Business and family budgeting for Nepal",
    description: "Business and family budgeting, built for how Nepal actually keeps a khata.",
  },
};

export default function MarketingLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <div className="site-light-scope flex min-h-screen flex-col">
      <Navbar />
      <main className="flex-1">{children}</main>
      <Footer />
    </div>
  );
}
