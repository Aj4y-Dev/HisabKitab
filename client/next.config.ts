import type { NextConfig } from "next";
import withBundleAnalyzerInit from "@next/bundle-analyzer";

// ANALYZE=true next build --webpack — @next/bundle-analyzer wraps the
// webpack config, so it's a no-op under the default Turbopack build/dev;
// it only does something on an explicit --webpack build run for this.
const withBundleAnalyzer = withBundleAnalyzerInit({
  enabled: process.env.ANALYZE === "true",
});

// Mocking is a UI-development aid — it ships a fixed mock session, a
// Service Worker that fabricates API responses, and fixture data. None
// of that may ever reach a real production build by accident. The one
// sanctioned exception is a deliberate mock-mode preview deployment
// (e.g. showing the UI to stakeholders before the real backend is
// wired up), opted into explicitly per build via ALLOW_MOCK_PREVIEW.
const isProductionBuild = process.env.NODE_ENV === "production";
const mockingEnabled = process.env.NEXT_PUBLIC_API_MOCKING === "enabled";
const allowMockPreview = process.env.ALLOW_MOCK_PREVIEW === "true";

if (isProductionBuild && mockingEnabled && !allowMockPreview) {
  throw new Error(
    "Refusing to build: NODE_ENV=production with NEXT_PUBLIC_API_MOCKING=enabled " +
      "would ship the mock session, MSW worker, and fixtures to production. " +
      "Set NEXT_PUBLIC_API_MOCKING=disabled (or unset it) for a real production build, " +
      "or set ALLOW_MOCK_PREVIEW=true if this is a deliberate mock-mode preview deploy.",
  );
}

// src/proxy.ts 404s /admin/** on any host but NEXT_PUBLIC_ADMIN_HOST, and
// redirects that host's non-admin requests to /admin — but only if it
// actually knows the admin host. A production build with this unset
// would otherwise silently fail open (no host check at all, /admin
// reachable from any domain) — same bar as the mock-safety guard above:
// fail the build loudly instead of shipping a silent security gap.
if (isProductionBuild && !process.env.NEXT_PUBLIC_ADMIN_HOST?.trim()) {
  throw new Error(
    "Refusing to build: NEXT_PUBLIC_ADMIN_HOST is not set. Without it, src/proxy.ts " +
      "cannot restrict /admin/** to its own hostname in production — every request " +
      "would fail open with no host check at all. Set NEXT_PUBLIC_ADMIN_HOST to the " +
      "admin panel's hostname (e.g. admin.hisabkitab.com) before building for production.",
  );
}

// Real backend origin for connect-src — same env var every API client in
// this app already reads (src/mocks/api-base.ts, axios-instance.ts).
// Falls back to same-origin (mock mode intercepts via Service Worker,
// never a real network hop) when unset.
const apiOrigin = process.env.NEXT_PUBLIC_API_URL?.trim();

// Official eSewa/Khalti domains a real checkout redirects to or posts a
// payment form against — no live gateway integration exists yet (mock-
// only, see docs/backend-gaps.md), so these are the two providers'
// documented public domains, not something confirmed against this app's
// own production traffic. Narrow this list once the real integration
// lands and the exact redirect targets are known.
const PAYMENT_GATEWAY_DOMAINS = [
  "https://esewa.com.np",
  "https://epay.esewa.com.np",
  "https://rc-epay.esewa.com.np",
  "https://khalti.com",
  "https://a.khalti.com",
  "https://pay.khalti.com",
];

const CSP_DIRECTIVES = [
  `default-src 'self'`,
  `script-src 'self' 'unsafe-inline' 'unsafe-eval'`,
  `style-src 'self' 'unsafe-inline'`,
  `img-src 'self' data: blob:`,
  `font-src 'self' data:`,
  `connect-src 'self'${apiOrigin ? ` ${apiOrigin}` : ""}`,
  `form-action 'self' ${PAYMENT_GATEWAY_DOMAINS.join(" ")}`,
  `frame-src ${PAYMENT_GATEWAY_DOMAINS.join(" ")}`,
  `frame-ancestors 'none'`,
  `base-uri 'self'`,
].join("; ");

const nextConfig: NextConfig = {
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: CSP_DIRECTIVES },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
      {
        // Belt-and-suspenders alongside the CSP frame-ancestors directive
        // above — older browsers that ignore CSP still honor this one.
        source: "/:path*",
        headers: [{ key: "X-Frame-Options", value: "DENY" }],
      },
    ];
  },
};

export default withBundleAnalyzer(nextConfig);
