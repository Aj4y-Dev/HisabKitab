import { IsEnum, IsOptional } from 'class-validator';
import { PaginationQueryDto } from 'src/common/pagination/pagination-query.dto';
import { PlanType } from 'src/subscription/enums';

export enum AdminAccountStatusFilter {
  ACTIVE = 'active',
  SUSPENDED = 'suspended',
  DELETED = 'deleted',
}

// `search` (inherited) matches email, phone, or fullName. `from`/`to`
// (inherited) filter by created date.
export class AdminAccountQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsEnum(AdminAccountStatusFilter)
  status?: AdminAccountStatusFilter;

  @IsOptional()
  @IsEnum(PlanType)
  plan?: PlanType;
}
