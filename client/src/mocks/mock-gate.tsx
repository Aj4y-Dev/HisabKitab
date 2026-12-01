"use client";

import { useEffect, useState } from "react";

const MOCKING_ENABLED = process.env.NEXT_PUBLIC_API_MOCKING === "enabled";

/**
 * Holds rendering until the MSW worker has confirmed it's actually
 * intercepting requests (see instrumentation-client.ts) — otherwise a
 * page's own first-paint data fetching can fire before that handshake
 * finishes and escape to the real network. A no-op once mocking is
 * off; in mock mode the gap is normally a handful of milliseconds.
 */
export default function MockGate({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(!MOCKING_ENABLED);

  useEffect(() => {
    if (!MOCKING_ENABLED || window.__mswReady) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setReady(true);
      return;
    }
    function onReady() {
      setReady(true);
    }
    window.addEventListener("msw:ready", onReady);
    return () => window.removeEventListener("msw:ready", onReady);
  }, []);

  if (!ready) return null;
  return <>{children}</>;
}
