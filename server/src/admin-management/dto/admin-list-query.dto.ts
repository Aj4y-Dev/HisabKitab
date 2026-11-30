import { IsEnum, IsOptional, IsUUID } from 'class-validator';
import { PaginationQueryDto } from 'src/common/pagination/pagination-query.dto';

export enum AdminStatusFilter {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
}

// `search` (inherited) matches email or fullName. `from`/`to`
// (inherited) filter by created date.
export class AdminListQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsEnum(AdminStatusFilter)
  status?: AdminStatusFilter;

  @IsOptional()
  @IsUUID()
  roleId?: string;
}
