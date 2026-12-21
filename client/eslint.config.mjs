import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

// Every module that belongs to the admin panel, named by convention
// (an "admin" or "admin-*" segment) rather than all living under one
// folder — mirrors the actual layout (src/app/admin, src/components/admin,
// src/features/admin-auth, src/features/admin-permissions, and a handful
// of admin-* files under src/lib, src/mocks, src/api).
const ADMIN_IMPORT_PATTERNS = [
  "@/app/admin/**",
  "**/app/admin/**",
  "@/components/admin/**",
  "**/components/admin/**",
  "@/features/admin-*/**",
  "@/features/admin-*",
  "**/features/admin-*/**",
  "**/features/admin-*",
  "@/lib/admin-*",
  "**/lib/admin-*",
  "@/mocks/admin-*",
  "@/mocks/handlers-admin-*",
  "**/mocks/admin-*",
  "**/mocks/handlers-admin-*",
  "@/api/admin-*",
  "**/api/admin-*",
];

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    // Admin code lives inside client/ (src/app/admin/**, src/features/
    // admin-*/**, etc.) but is a separately-hosted surface in production
    // (host-gated by src/proxy.ts) — tenant routes/components must never
    // import it, so its bundle never ships to tenant-facing pages. Admin
    // files themselves are excluded below; they're the one place these
    // imports are legitimate.
    files: ["src/**/*.{ts,tsx}"],
    ignores: [
      "src/app/admin/**",
      "src/components/admin/**",
      "src/features/admin-*/**",
      "src/lib/admin-*",
      "src/mocks/admin-*",
      "src/mocks/handlers-admin-*",
      "src/mocks/fixtures/admin-*",
      "src/api/admin-*",
      "src/proxy.ts",
    ],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ADMIN_IMPORT_PATTERNS,
              message:
                "Admin-only code must not be imported from tenant routes/components — the admin panel is a separately-hosted surface in production (see src/proxy.ts) and must not end up in a tenant page's bundle.",
            },
          ],
        },
      ],
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Generated/vendored — never hand-edited, never linted.
    "src/api/generated/**",
    "public/mockServiceWorker.js",
    // Playwright's own output — trace .zips get unpacked here on inspection
    // and bundle vendored (minified, third-party) JS resources that trip
    // react-hooks/rules-of-hooks and other rules meant for our own code.
    "test-results/**",
    "playwright-report/**",
  ]),
]);

export default eslintConfig;
