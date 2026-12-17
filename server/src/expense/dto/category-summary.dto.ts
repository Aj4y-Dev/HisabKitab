import { ApiProperty } from '@nestjs/swagger';

export class CategorySummaryRowDto {
  @ApiProperty()
  category!: string;

  @ApiProperty()
  total!: number;
}
