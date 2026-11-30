import { IsOptional, IsString } from 'class-validator';
import { PaginationQueryDto } from 'src/common/pagination/pagination-query.dto';

// `search` (inherited) matches the workspace's own name. `from`/`to`
// (inherited) filter by created date.
export class AdminWorkspaceQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsString()
  status?: string;
}
