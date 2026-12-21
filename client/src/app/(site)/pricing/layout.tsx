import type { Metadata } from "next";

// pricing/page.tsx is a client component ("use client" — it has interactive
// plan-comparison state), so it can't export its own metadata; this server
// layout sits above it purely to give the route its own title/OG.
export const metadata: Metadata = {
  title: "Pricing",
  description: "Simple, transparent pricing for HisabKitab's business and family plans.",
  openGraph: {
    title: "HisabKitab Pricing",
    description: "Simple, transparent pricing for HisabKitab's business and family plans.",
  },
};

export default function PricingLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return children;
}
