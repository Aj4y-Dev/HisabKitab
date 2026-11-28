import { PartialType } from '@nestjs/swagger';
import { CreateFamilyExpenseDto } from './create-family-expense.dto';

export class UpdateFamilyExpenseDto extends PartialType(
  CreateFamilyExpenseDto,
) {}
