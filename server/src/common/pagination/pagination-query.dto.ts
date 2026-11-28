import { Type } from 'class-transformer';
import {
  IsDateString,
  IsInt,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

/**
 * Shared list-endpoint query shape: page/limit (capped at 100), a free-text
 * search, and an optional created-at date range. Module-specific query DTOs
 * extend this and add their own filters (status, customerId, etc.).
 *
 * Relies on the global ValidationPipe's `transform: true` +
 * `enableImplicitConversion: true` to coerce query-string numbers/dates.
 */
export class PaginationQueryDto {
  @ApiPropertyOptional({
    default: 1,
    minimum: 1,
    description: 'Page number (1-based)',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = 1;

  @ApiPropertyOptional({
    default: 20,
    minimum: 1,
    maximum: 100,
    description: 'Page size, capped at 100',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit: number = 20;

  @ApiPropertyOptional({ description: 'Free-text search' })
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({
    description: 'Only rows created on/after this date (ISO 8601)',
  })
  @IsOptional()
  @IsDateString()
  from?: string;

  @ApiPropertyOptional({
    description: 'Only rows created on/before this date (ISO 8601)',
  })
  @IsOptional()
  @IsDateString()
  to?: string;
}
