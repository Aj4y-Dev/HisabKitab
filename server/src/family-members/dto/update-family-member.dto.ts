import { OmitType, PartialType } from '@nestjs/swagger';
import { CreateFamilyMemberDto } from './create-family-member.dto';

// account_id is omitted on top of the usual PartialType — allowing it on
// update would let a client re-parent an existing member record to a
// different user account after creation.
export class UpdateFamilyMemberDto extends PartialType(
  OmitType(CreateFamilyMemberDto, ['account_id']),
) {}
