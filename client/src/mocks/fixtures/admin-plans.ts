/**
 * Seed data for the admin panel's Plans page (Phase 3). Entitlements and
 * feature flags mirror the tenant app's own PLANS array and
 * FEATURES_BY_PLAN map (src/mocks/handlers.ts) exactly — editing a plan
 * here is meant to be the admin-side view of the same real data the
 * tenant pricing/upgrade pages already assume, not a parallel universe.
 * `subscriptionCount` is a placeholder (0) — handlers-admin-plans.ts
 * always overlays the live count from the Subscriptions store.
 */
import type { AdminPlanRow } from "@/api/admin-types";

export function seedAdminPlans(): AdminPlanRow[] {
  return [
    {
      id: "plan-free",
      type: "free",
      name: "Free",
      priceMonthly: 0,
      priceYearly: 0,
      isActive: true,
      isPublic: true,
      subscriptionCount: 0,
      entitlements: [
        { key: "maxBusinesses", label: "Max businesses", limit: 1 },
        { key: "maxStaffPerBusiness", label: "Max staff per business", limit: 1 },
        { key: "maxProductsPerBusiness", label: "Max products per business", limit: 30 },
        { key: "maxInvoicesPerMonth", label: "Max invoices per month", limit: 20 },
      ],
      features: [
        { key: "family_module_enabled", label: "Family workspace", enabled: true },
        { key: "reports_enabled", label: "Reports", enabled: false },
        { key: "export_enabled", label: "CSV export", enabled: false },
      ],
    },
    {
      id: "plan-basic",
      type: "basic",
      name: "Basic",
      priceMonthly: 999,
      priceYearly: 799 * 12,
      isActive: true,
      isPublic: true,
      subscriptionCount: 0,
      entitlements: [
        { key: "maxBusinesses", label: "Max businesses", limit: 1 },
        { key: "maxStaffPerBusiness", label: "Max staff per business", limit: 3 },
        { key: "maxProductsPerBusiness", label: "Max products per business", limit: 500 },
        { key: "maxInvoicesPerMonth", label: "Max invoices per month", limit: 300 },
      ],
      features: [
        { key: "family_module_enabled", label: "Family workspace", enabled: true },
        { key: "reports_enabled", label: "Reports", enabled: true },
        { key: "export_enabled", label: "CSV export", enabled: false },
      ],
    },
    {
      id: "plan-pro",
      type: "pro",
      name: "Pro",
      priceMonthly: 2499,
      priceYearly: 1999 * 12,
      isActive: true,
      isPublic: true,
      subscriptionCount: 0,
      entitlements: [
        { key: "maxBusinesses", label: "Max businesses", limit: 1 },
        { key: "maxStaffPerBusiness", label: "Max staff per business", limit: 15 },
        { key: "maxProductsPerBusiness", label: "Max products per business", limit: -1 },
        { key: "maxInvoicesPerMonth", label: "Max invoices per month", limit: -1 },
      ],
      features: [
        { key: "family_module_enabled", label: "Family workspace", enabled: true },
        { key: "reports_enabled", label: "Reports", enabled: true },
        { key: "export_enabled", label: "CSV export", enabled: true },
      ],
    },
    {
      id: "plan-enterprise",
      type: "enterprise",
      name: "Enterprise",
      priceMonthly: -1,
      priceYearly: -1,
      isActive: true,
      isPublic: true,
      subscriptionCount: 0,
      entitlements: [
        { key: "maxBusinesses", label: "Max businesses", limit: -1 },
        { key: "maxStaffPerBusiness", label: "Max staff per business", limit: -1 },
        { key: "maxProductsPerBusiness", label: "Max products per business", limit: -1 },
        { key: "maxInvoicesPerMonth", label: "Max invoices per month", limit: -1 },
      ],
      features: [
        { key: "family_module_enabled", label: "Family workspace", enabled: true },
        { key: "reports_enabled", label: "Reports", enabled: true },
        { key: "export_enabled", label: "CSV export", enabled: true },
      ],
    },
  ];
}
