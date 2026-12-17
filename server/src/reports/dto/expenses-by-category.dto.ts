import { ApiProperty } from '@nestjs/swagger';

export class ExpenseCategoryRowDto {
  @ApiProperty()
  category!: string;

  @ApiProperty()
  total!: number;
}

export class ExpensesByCategoryDto {
  @ApiProperty({ type: [ExpenseCategoryRowDto] })
  categories!: ExpenseCategoryRowDto[];
}
