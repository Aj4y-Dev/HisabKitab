import type { NextConfig } from "next";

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

const nextConfig: NextConfig = {
  /* config options here */
};

export default nextConfig;
