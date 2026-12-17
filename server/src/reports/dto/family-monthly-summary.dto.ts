import { ApiProperty } from '@nestjs/swagger';

export class FamilyMonthlySummaryRowDto {
  @ApiProperty({
    description: "Month start, ISO 8601 date (e.g. '2026-03-01')",
  })
  month!: string;

  @ApiProperty()
  income!: number;

  @ApiProperty()
  expenses!: number;

  @ApiProperty({ description: 'income - expenses' })
  net!: number;
}

export class FamilyMonthlySummaryDto {
  @ApiProperty({ type: [FamilyMonthlySummaryRowDto] })
  months!: FamilyMonthlySummaryRowDto[];
}
