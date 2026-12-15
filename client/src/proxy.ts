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
 * workflow assumes a single dev server. Without NEXT_PUBLIC_ADMIN_HOST
 * configured, a production build fails open (no host enforcement)
 * rather than 404ing every `/admin/**` request outright — a missing
 * env var shouldn't silently lock out the admin panel, but see
 * docs/admin-overview.md for the deployment checklist that flags this.
 */
export function proxy(request: NextRequest) {
  if (process.env.NODE_ENV !== "production") {
    return NextResponse.next();
  }

  const adminHost = process.env.NEXT_PUBLIC_ADMIN_HOST?.toLowerCase();
  if (!adminHost) {
    return NextResponse.next();
  }

  const host = (request.headers.get("host") ?? "").split(":")[0].toLowerCase();
  const isAdminHost = host === adminHost;
  const isAdminPath = request.nextUrl.pathname.startsWith("/admin");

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
