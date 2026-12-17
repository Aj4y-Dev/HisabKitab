import { ApiProperty } from '@nestjs/swagger';

export class FamilyExpenseCategoryRowDto {
  @ApiProperty()
  category!: string;

  @ApiProperty()
  total!: number;
}

export class FamilyExpensesByCategoryDto {
  @ApiProperty({ type: [FamilyExpenseCategoryRowDto] })
  categories!: FamilyExpenseCategoryRowDto[];
}
