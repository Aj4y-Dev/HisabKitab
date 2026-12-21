import type { Metadata } from "next";

// contact/page.tsx is a client component ("use client" — it has a stateful
// form), so it can't export its own metadata; this server layout sits above
// it purely to give the route its own title/OG.
export const metadata: Metadata = {
  title: "Contact",
  description: "Get in touch with the HisabKitab team.",
  openGraph: {
    title: "Contact HisabKitab",
    description: "Get in touch with the HisabKitab team.",
  },
};

export default function ContactLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return children;
}
