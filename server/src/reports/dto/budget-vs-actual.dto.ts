import { ApiProperty } from '@nestjs/swagger';

export class BudgetVsActualRowDto {
  @ApiProperty()
  budgetId!: string;

  @ApiProperty({ nullable: true, type: String })
  category!: string | null;

  @ApiProperty({
    nullable: true,
    type: String,
    description: 'Set only for a budget scoped to one member',
  })
  memberId!: string | null;

  @ApiProperty()
  limitAmount!: number;

  @ApiProperty()
  spent!: number;

  @ApiProperty()
  remaining!: number;

  @ApiProperty()
  percentUsed!: number;
}

export class BudgetVsActualDto {
  @ApiProperty({ type: [BudgetVsActualRowDto] })
  budgets!: BudgetVsActualRowDto[];
}
