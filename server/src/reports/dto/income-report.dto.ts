import { ApiProperty } from '@nestjs/swagger';

export class IncomeBySourceRowDto {
  @ApiProperty()
  source!: string;

  @ApiProperty()
  total!: number;
}

export class IncomeByMemberRowDto {
  @ApiProperty()
  memberId!: string;

  @ApiProperty()
  memberName!: string;

  @ApiProperty({
    nullable: true,
    type: Number,
    description:
      "null when PRIVATE privacy mode hides another member's total from this viewer",
  })
  total!: number | null;

  @ApiProperty()
  totalHidden!: boolean;
}

// backend-gaps.md #24 — a child viewer always gets both arrays empty
// (family-privacy.ts: income is invisible to a child entirely).
export class IncomeReportDto {
  @ApiProperty({ type: [IncomeBySourceRowDto] })
  bySource!: IncomeBySourceRowDto[];

  @ApiProperty({ type: [IncomeByMemberRowDto] })
  byMember!: IncomeByMemberRowDto[];
}
