import { IsOptional, Matches } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

export class FamilyDashboardQueryDto {
  @ApiPropertyOptional({
    description: '"YYYY-MM" (AD). Defaults to the current month.',
    example: '2026-12',
  })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}$/, { message: 'month must be in YYYY-MM format' })
  month?: string;
}
