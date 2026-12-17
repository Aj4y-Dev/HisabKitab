import { ApiProperty } from '@nestjs/swagger';

export class MemberSummaryRowDto {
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
