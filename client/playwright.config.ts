import { defineConfig } from "@playwright/test";

const PORT = 3100;

export default defineConfig({
  testDir: "./tests",
  fullyParallel: false,
  retries: 0,
  reporter: [["list"]],
  timeout: 30_000,
  use: {
    baseURL: `http://localhost:${PORT}`,
    // The route-check test takes its own screenshots explicitly (that's
    // the deliverable) — Playwright shouldn't also auto-capture one per
    // step. Traces/video are expensive to write and only useful for a
    // failure, so keep them off the happy path and only retain them
    // when a test actually fails.
    screenshot: "off",
    trace: "retain-on-failure",
    video: "retain-on-failure",
  },
  webServer: {
    command: `pnpm exec next dev --port ${PORT}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
    env: {
      NEXT_PUBLIC_API_MOCKING: "enabled",
      NEXT_PUBLIC_API_URL: "http://localhost:4000",
      NEXT_TELEMETRY_DISABLED: "1",
    },
  },
});
