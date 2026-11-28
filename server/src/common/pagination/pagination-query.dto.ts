import { Type } from 'class-transformer';
import {
  IsDateString,
  IsInt,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';

/**
 * Shared list-endpoint query shape: page/limit (capped at 100), a free-text
 * search, and an optional created-at date range. Module-specific query DTOs
 * extend this and add their own filters (status, customerId, etc.).
 *
 * Relies on the global ValidationPipe's `transform: true` +
 * `enableImplicitConversion: true` to coerce query-string numbers/dates.
 */
export class PaginationQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit: number = 20;

  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @IsDateString()
  from?: string;

  @IsOptional()
  @IsDateString()
  to?: string;
}
