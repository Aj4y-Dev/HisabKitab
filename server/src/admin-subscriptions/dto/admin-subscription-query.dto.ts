import { IsEnum, IsInt, IsOptional, Min } from 'class-validator';
import { Type } from 'class-transformer';
import { PaginationQueryDto } from 'src/common/pagination/pagination-query.dto';
import { PlanType, SubscriptionStatus } from 'src/subscription/enums';

export class AdminSubscriptionQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsEnum(PlanType)
  plan?: PlanType;

  @IsOptional()
  @IsEnum(SubscriptionStatus)
  status?: SubscriptionStatus;

  // Subscriptions whose expiresAt falls within the next N days.
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  expiringWithinDays?: number;
}
