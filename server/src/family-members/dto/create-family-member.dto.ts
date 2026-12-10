import {
  IsDateString,
  IsEmail,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
} from 'class-validator';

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

  @IsOptional()
  @IsString()
  role?: string;

  @IsOptional()
  @IsString()
  status?: string;
}
