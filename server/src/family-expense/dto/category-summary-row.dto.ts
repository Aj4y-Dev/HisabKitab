import { ApiProperty } from '@nestjs/swagger';

export class FamilyCategorySummaryRowDto {
  @ApiProperty()
  category!: string;

  @ApiProperty()
  total!: number;
}
