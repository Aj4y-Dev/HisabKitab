import { defineConfig } from "orval";

// Only the tenant-facing surface — the fetched spec is the whole app's
// combined Swagger document (admin routes included), since the backend
// doesn't expose a separate admin-only JSON. This client only ever
// talks to the tenant API, so admin tags are filtered out entirely
// rather than generating (and never using) hooks for them.
const TENANT_TAGS = [
  "Allowances",
  "Audit Logs",
  "Auth",
  "Bills",
  "Budgets",
  "Businesses",
  "Categories",
  "Customers",
  "Expenses",
  "Families",
  "Family Expenses",
  "Family Income",
  "Family Members",
  "Goal Contributions",
  "Health",
  "Invoice Items",
  "Invoices",
  "Khata Entries",
  "Loans",
  "Notifications",
  "Permissions",
  "Products",
  "Purchase Items",
  "Purchases",
  "Savings Goals",
  "Staff",
  "Stock Transactions",
  "Subscription",
  "Suppliers",
];

export default defineConfig({
  hisabkitab: {
    input: {
      target: "./openapi/tenant-spec.json",
      filters: { tags: TENANT_TAGS },
    },
    output: {
      mode: "tags-split",
      target: "./src/api/generated",
      schemas: "./src/api/generated/models",
      client: "react-query",
      httpClient: "axios",
      mock: {
        generators: [{ type: "msw", delay: 0, useExamples: true }],
      },
      override: {
        mutator: {
          path: "./src/api/axios-instance.ts",
          name: "customInstance",
        },
        query: {
          signal: true,
        },
        mock: {
          // Overridden per-schema with realistic Nepali data — see
          // src/mocks/overrides.ts. Orval calls this for every
          // primitive/object it can't infer a better faker call for.
          properties: {
            "/email/i": () => "faker.internet.email()",
          },
        },
      },
    },
  },
  "hisabkitab-zod": {
    input: {
      target: "./openapi/tenant-spec.json",
      filters: { tags: TENANT_TAGS },
    },
    output: {
      mode: "tags-split",
      target: "./src/api/generated/zod",
      client: "zod",
      fileExtension: ".zod.ts",
    },
  },
});
