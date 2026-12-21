import { notFound } from "next/navigation";

// /dev/** is an internal UI-kit showcase with no nav link of its own —
// real for every dev/mock-preview build, but same bar as mock data and
// the scenario toolbar: never reachable from a real production deploy.
// A layout-level check (rather than relying solely on proxy.ts) holds
// even if a route under here is static-optimized and middleware doesn't
// get a chance to run on every request.
export default function DevLayout({ children }: { children: React.ReactNode }) {
  if (process.env.NODE_ENV === "production") notFound();
  return children;
}
