import { Type } from 'class-transformer';
import { IsDateString, IsIn, IsOptional } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

export class DashboardQueryDto {
  @ApiPropertyOptional({
    description:
      'Start of the reporting range (ISO 8601). Defaults to start of today.',
  })
  @IsOptional()
  @IsDateString()
  from?: string;

  @ApiPropertyOptional({
    description: 'End of the reporting range (ISO 8601). Defaults to now.',
  })
  @IsOptional()
  @IsDateString()
  to?: string;

  @ApiPropertyOptional({
    description:
      'Length of salesTrend, in days — independent of from/to. Defaults to 30.',
    enum: [7, 30],
    default: 30,
  })
  @IsOptional()
  @Type(() => Number)
  @IsIn([7, 30])
  trendDays?: number;
}
