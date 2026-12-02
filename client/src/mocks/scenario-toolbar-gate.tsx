"use client";

import { lazy, Suspense } from "react";

const MOCKING_ENABLED = process.env.NEXT_PUBLIC_API_MOCKING === "enabled";

// `MOCKING_ENABLED` is a literal (true/false) after Next inlines
// NEXT_PUBLIC_* vars at build time, so when mocking is off this ternary
// collapses to a dead branch and the bundler drops the import() (and
// everything scenario-toolbar.tsx pulls in — scenario.ts, the Select
// primitives) entirely, rather than just code-splitting it into a lazy
// chunk that's still shipped. Pairs with next.config.ts's build guard,
// which refuses a NODE_ENV=production build with mocking left on.
const LazyScenarioToolbar = MOCKING_ENABLED
  ? lazy(() => import("./scenario-toolbar"))
  : null;

export default function ScenarioToolbarGate() {
  if (!LazyScenarioToolbar) return null;
  return (
    <Suspense fallback={null}>
      <LazyScenarioToolbar />
    </Suspense>
  );
}
