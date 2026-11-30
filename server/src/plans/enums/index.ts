// What a plan's entitlement rows are keyed by, and what
// EntitlementGuard/@RequiresEntitlement() check against. BUSINESS/FAMILY
// limits are account-wide (how many you own, total); STAFF/PRODUCT/
// INVOICE_MONTHLY are scoped per business (see EntitlementService) — a
// "5 staff" plan limit reads more naturally as "5 staff per shop" than
// "5 staff total across every shop you own" for a shop-management app.
export enum ResourceType {
  BUSINESS = 'business',
  FAMILY = 'family',
  STAFF = 'staff',
  PRODUCT = 'product',
  INVOICE_MONTHLY = 'invoice_monthly',
}

// On/off feature gates — distinct from ResourceType's numeric limits.
// A plan either has a feature or it doesn't; there's no "how many".
export enum FeatureKey {
  FAMILY_MODULE = 'family_module_enabled',
  REPORTS = 'reports_enabled',
  EXPORT = 'export_enabled',
}
