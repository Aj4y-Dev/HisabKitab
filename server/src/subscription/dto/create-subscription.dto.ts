import { IsEnum, IsDateString } from 'class-validator';
import { PlanType, BillingCycle } from '../enums';

export class CreateSubscriptionDto {
  @IsEnum(PlanType)
  planType!: PlanType;

  @IsEnum(BillingCycle)
  billingCycle!: BillingCycle;

  @IsDateString()
  startsAt!: string;

  @IsDateString()
  expiresAt!: string;
}
