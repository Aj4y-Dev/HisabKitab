import { IsIn, IsOptional, IsDateString } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

export class ReportsDateRangeDto {
  @ApiPropertyOptional({
    description: 'Only rows on/after this date (ISO 8601)',
  })
  @IsOptional()
  @IsDateString()
  from?: string;

  @ApiPropertyOptional({
    description: 'Only rows on/before this date (ISO 8601)',
  })
  @IsOptional()
  @IsDateString()
  to?: string;
}

export type SalesSummaryGroupBy = 'day' | 'week' | 'month';

export class SalesSummaryQueryDto extends ReportsDateRangeDto {
  @ApiPropertyOptional({ enum: ['day', 'week', 'month'], default: 'day' })
  @IsOptional()
  @IsIn(['day', 'week', 'month'])
  groupBy?: SalesSummaryGroupBy;
}
