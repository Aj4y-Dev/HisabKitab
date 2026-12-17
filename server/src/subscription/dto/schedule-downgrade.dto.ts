import { IsEnum, IsUUID } from 'class-validator';
import { BillingCycle } from '../enums';

export class ScheduleDowngradeDto {
  @IsUUID()
  planId!: string;

  @IsEnum(BillingCycle)
  billingCycle!: BillingCycle;
}
