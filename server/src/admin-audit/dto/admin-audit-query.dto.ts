import { IsIn, IsOptional, IsString, IsUUID } from 'class-validator';
import { PaginationQueryDto } from 'src/common/pagination/pagination-query.dto';

// `search` (inherited) loosely matches action/targetType. `from`/`to`
// (inherited) filter by createdAt — when this event happened, not when
// the target itself was created.
export class AdminAuditQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsUUID()
  adminId?: string;

  // Partial match (ILIKE) — action values are "METHOD /path" strings
  // (see AdminAuditInterceptor), not a fixed enum.
  @IsOptional()
  @IsString()
  action?: string;

  @IsOptional()
  @IsString()
  targetType?: string;

  @IsOptional()
  @IsString()
  targetId?: string;

  @IsOptional()
  @IsIn(['success', 'failure'])
  outcome?: 'success' | 'failure';
}
