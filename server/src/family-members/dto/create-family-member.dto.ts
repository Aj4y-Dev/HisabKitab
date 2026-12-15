import {
  IsDateString,
  IsEmail,
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
} from 'class-validator';
import {
  FamilyMemberRole,
  FamilyMemberStatus,
} from '../entities/family-member.entity';

export class CreateFamilyMemberDto {
  // family_id is deliberately NOT here — it's derived from the
  // :familyId route param server-side (see FamilyMembersController),
  // never trusted from the client body. Previously this let a client
  // attach a member record to an arbitrary family by just naming a
  // different family_id in the request.

  // Optional (backend-gaps.md #6) — omit it to create a "tracked only"
  // member with no login, e.g. a child or dependent budgeted for but not
  // invited to claim an account (yet, or ever).
  @IsOptional()
  @IsUUID()
  account_id?: string;

  @IsString()
  name!: string;

  @IsOptional()
  @IsString()
  relationship?: string;

  @IsOptional()
  @IsEmail()
  email?: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsOptional()
  @IsDateString()
  dob?: string;

  @IsOptional()
  @IsString()
  occupation?: string;

  @IsOptional()
  @IsNumber()
  monthly_income?: number;

  // backend-gaps.md #28: real enum now, not free text — "admin" has no
  // meaning here beyond the family owner's own account, which is never
  // itself a FamilyMember row, so this is effectively "adult" | "child"
  // in practice, but the full enum is accepted/validated consistently.
  @IsOptional()
  @IsEnum(FamilyMemberRole)
  role?: FamilyMemberRole;

  // backend-gaps.md #30: a client-sent status is accepted (e.g. an
  // explicit ACTIVE on create) but INVITED/DECLINED only ever get set
  // by the invite flow itself (src/invite), never directly.
  @IsOptional()
  @IsEnum(FamilyMemberStatus)
  status?: FamilyMemberStatus;
}
