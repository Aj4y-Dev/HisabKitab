import { IsOptional, IsBooleanString } from 'class-validator';
import { PaginationQueryDto } from 'src/common/pagination/pagination-query.dto';

// Extends the shared pagination DTO with product-specific filters. Needed
// as its own class (rather than a bare @Query('lowStock') alongside
// @Query() query: PaginationQueryDto) because the global ValidationPipe's
// forbidNonWhitelisted would otherwise reject `lowStock` as an unknown
// field on PaginationQueryDto.
export class ProductQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsBooleanString()
  lowStock?: string;
}
