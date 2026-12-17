import { ApiProperty } from '@nestjs/swagger';

export class BudgetProgressDto {
  @ApiProperty()
  limitAmount!: number;

  @ApiProperty()
  spent!: number;

  @ApiProperty()
  remaining!: number;

  @ApiProperty()
  percentUsed!: number;
}
