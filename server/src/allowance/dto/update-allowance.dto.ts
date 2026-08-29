import { PartialType, OmitType } from '@nestjs/mapped-types';
import { CreateAllowanceDto } from './create-allowance.dto';

// childId/parentId excluded from updates — reassigning who an allowance
// belongs to isn't a "patch", it's really a different allowance; delete
// and recreate if the relationship itself needs to change.
export class UpdateAllowanceDto extends PartialType(
  OmitType(CreateAllowanceDto, ['childId', 'parentId'] as const),
) {}
