import { ResourceType } from 'src/plans/enums';

// Response shape for GET /subscription/me — plain classes (no
// class-validator decorators needed, never a request body) so the
// @nestjs/swagger CLI plugin documents them from these TS types, same
// convention as elsewhere in this codebase (e.g. dashboard response DTOs).

export class SubscriptionMePlanDto {
  id!: string;
  type!: string;
  name!: string;
}

export class SubscriptionMeUsageDto {
  resource!: ResourceType;
  limit!: number | null;
  used!: number;
}

// Keyed by FeatureKey (src/plans/enums) — spelled out as literal fields
// rather than `Record<FeatureKey, boolean>` so the Swagger plugin can
// document each key individually instead of an opaque dictionary.
export class SubscriptionMeFeaturesDto {
  family_module_enabled!: boolean;
  reports_enabled!: boolean;
  export_enabled!: boolean;
}

export class SubscriptionMeResponseDto {
  plan!: SubscriptionMePlanDto;
  status!: string;
  billingCycle!: string;
  startsAt!: Date;
  expiresAt!: Date;
  usage!: SubscriptionMeUsageDto[];
  features!: SubscriptionMeFeaturesDto;
}
