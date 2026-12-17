import { ApiProperty } from '@nestjs/swagger';

export class ProfitEstimateDto {
  @ApiProperty({
    description: 'Sum of invoice totals in range (DRAFT/CANCELLED excluded)',
  })
  revenue!: number;

  @ApiProperty({
    description:
      "Cost of goods sold — units sold in range times each product's average purchase cost to date",
  })
  cogs!: number;

  @ApiProperty({ description: 'Sum of recorded business expenses in range' })
  expenses!: number;

  @ApiProperty({ description: 'revenue - cogs - expenses' })
  profit!: number;
}
