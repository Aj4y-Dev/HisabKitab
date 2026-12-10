// Response shape for GET /plans (public plan catalog, backend-gaps.md #1).
// Plain classes, no class-validator decorators — never a request body.

export class PublicPlanEntitlementsDto {
  maxBusinesses!: number; // -1 = unlimited
  maxStaffPerBusiness!: number;
  maxProductsPerBusiness!: number;
  maxInvoicesPerMonth!: number;
}

export class PublicPlanDto {
  id!: string;
  name!: string;
  slug!: string;
  priceMonthly!: number;
  priceYearly!: number;
  entitlements!: PublicPlanEntitlementsDto;
  features!: string[];
  isPopular?: boolean;
}
