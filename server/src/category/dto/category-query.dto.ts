import { IsOptional, IsBooleanString } from 'class-validator';
import { PaginationQueryDto } from 'src/common/pagination/pagination-query.dto';

export class CategoryQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsBooleanString()
  tree?: string;
}
