/**
 * Runs client-side only, before hydration — see Next's own docs on
 * this file. Starting the MSW worker here (rather than from a
 * component's useEffect + dynamic import) avoids `msw/browser` ever
 * being resolved from the SSR bundle, where its package.json
 * explicitly blocks the "node" export condition and the build fails
 * to resolve it.
 */
if (process.env.NEXT_PUBLIC_API_MOCKING === "enabled") {
  import("./mocks/browser").then(({ worker }) => {
    void worker
      .start({
        onUnhandledFrame: "bypass",
        serviceWorker: { url: "/mockServiceWorker.js" },
      })
      .then(() => {
        // MSW's worker.start() does a handshake with the (already
        // registered) service worker before it actually intercepts
        // anything — a page's own data fetching can otherwise fire
        // and escape to the real network in the gap before this
        // resolves. <MockGate> (mounted at the root layout) holds
        // rendering until this flips, so that race never happens.
        window.__mswReady = true;
        window.dispatchEvent(new Event("msw:ready"));
      });
  });
}

declare global {
  interface Window {
    __mswReady?: boolean;
  }
}

// Forces this file to be treated as a module (required for the global
// augmentation above) — it otherwise has no top-level import/export.
export {};
