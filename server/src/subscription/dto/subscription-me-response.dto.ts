import { ApiProperty } from '@nestjs/swagger';
import { ResourceType } from 'src/plans/enums';

// Response shape for GET /subscription/me — plain classes (no
// class-validator decorators needed, never a request body). Explicit
// @ApiProperty() throughout (not left to the @nestjs/swagger CLI
// plugin's inference) — the plugin's model visitor flagged a false
// "circular dependency" on `usage` when this file had no explicit
// decorators at all, specifically under ts-jest's per-file transform
// order (never reproduced under a real `nest build`); explicit
// decorators sidestep that inference path entirely.

export class SubscriptionMePlanDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  type!: string;

  @ApiProperty()
  name!: string;
}

export class SubscriptionMeUsageDto {
  @ApiProperty({ enum: ResourceType })
  resource!: ResourceType;

  @ApiProperty({ nullable: true, type: Number })
  limit!: number | null;

  @ApiProperty()
  used!: number;
}

// Keyed by FeatureKey (src/plans/enums) — spelled out as literal fields
// rather than `Record<FeatureKey, boolean>` so the Swagger plugin can
// document each key individually instead of an opaque dictionary.
export class SubscriptionMeFeaturesDto {
  @ApiProperty()
  family_module_enabled!: boolean;

  @ApiProperty()
  reports_enabled!: boolean;

  @ApiProperty()
  export_enabled!: boolean;
}

// backend-gaps.md #33 — null unless a downgrade is scheduled
// (Subscription.pendingPlanId set, via POST /subscription/downgrade).
export class ScheduledDowngradeDto {
  @ApiProperty()
  planId!: string;

  @ApiProperty()
  planType!: string;

  @ApiProperty()
  planName!: string;

  @ApiProperty()
  billingCycle!: string;

  @ApiProperty()
  effectiveAt!: Date;
}

export class SubscriptionMeResponseDto {
  @ApiProperty({ type: SubscriptionMePlanDto })
  plan!: SubscriptionMePlanDto;

  @ApiProperty()
  status!: string;

  @ApiProperty()
  billingCycle!: string;

  @ApiProperty()
  startsAt!: Date;

  @ApiProperty()
  expiresAt!: Date;

  @ApiProperty({ type: [SubscriptionMeUsageDto] })
  usage!: SubscriptionMeUsageDto[];

  @ApiProperty({ type: SubscriptionMeFeaturesDto })
  features!: SubscriptionMeFeaturesDto;

  @ApiProperty({ type: ScheduledDowngradeDto, nullable: true })
  scheduledDowngrade!: ScheduledDowngradeDto | null;
}
