import { PartialType, OmitType } from '@nestjs/mapped-types';
import { CreateFamilyIncomeDto } from './create-family-income.dto';

// memberId excluded — reassigning whose income a record belongs to isn't
// a patch, same reasoning as Allowance's childId/parentId exclusion.
export class UpdateFamilyIncomeDto extends PartialType(
  OmitType(CreateFamilyIncomeDto, ['memberId'] as const),
) {}
