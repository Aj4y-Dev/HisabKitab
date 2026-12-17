import { ApiProperty } from '@nestjs/swagger';

export class DebtOverviewRowDto {
  @ApiProperty()
  type!: string;

  @ApiProperty({ nullable: true, type: String })
  lender!: string | null;

  @ApiProperty()
  principal!: number;

  @ApiProperty()
  remaining!: number;

  @ApiProperty()
  count!: number;
}

export class DebtOverviewDto {
  @ApiProperty({ type: [DebtOverviewRowDto] })
  loans!: DebtOverviewRowDto[];

  @ApiProperty()
  totalPrincipal!: number;

  @ApiProperty()
  totalRemaining!: number;
}
