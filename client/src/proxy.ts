import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

/**
 * Host-based split between the tenant app and the admin panel — both
 * live in this one Next.js app/build, but in production they're meant
 * to be reached through two different hostnames (e.g.
 * app.hisabkitab.com vs admin.hisabkitab.com), set via
 * NEXT_PUBLIC_ADMIN_HOST. This is defense-in-depth on top of
 * AdminAuthGuard/useAdminPermissions, not a replacement for them: a
 * request that reaches `/admin/**` on the wrong host never gets far
 * enough to hit real admin auth or data; one that reaches it on the
 * right host still goes through the real auth/permission checks.
 *
 * Dev is intentionally exempt — one `localhost` origin serves both
 * trees locally, the same way the rest of this app's mock-first
 * workflow assumes a single dev server. There is no runtime fail-open
 * path for a missing NEXT_PUBLIC_ADMIN_HOST: next.config.ts refuses to
 * even produce a production build without it set, so the fallback
 * below (treating /admin/** as unreachable) is unreachable in practice
 * — it exists only so this function still fails *closed*, never open,
 * if that invariant is ever somehow violated.
 */
export function proxy(request: NextRequest) {
  if (process.env.NODE_ENV !== "production") {
    return NextResponse.next();
  }

  // /dev/components is an internal UI-kit showcase page with no nav link
  // of its own — real in every dev/mock-preview build, but same bar as
  // mock data and the scenario toolbar: never reachable from a real
  // production deploy, regardless of how someone finds the URL.
  if (request.nextUrl.pathname.startsWith("/dev")) {
    return new NextResponse(null, { status: 404 });
  }

  const adminHost = process.env.NEXT_PUBLIC_ADMIN_HOST?.toLowerCase();
  const isAdminPath = request.nextUrl.pathname.startsWith("/admin");
  if (!adminHost) {
    return isAdminPath ? new NextResponse(null, { status: 404 }) : NextResponse.next();
  }

  const host = (request.headers.get("host") ?? "").split(":")[0].toLowerCase();
  const isAdminHost = host === adminHost;

  if (isAdminPath && !isAdminHost) {
    return new NextResponse(null, { status: 404 });
  }
  if (!isAdminPath && isAdminHost) {
    return NextResponse.redirect(new URL("/admin", request.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|mockServiceWorker.js).*)"],
};
