import { IsNotEmpty, IsString, MinLength } from 'class-validator';

export class AcceptAdminInviteDto {
  @IsString()
  @IsNotEmpty()
  token!: string;

  // Same rule as AdminChangePasswordDto.newPassword — admin passwords
  // are at least 12 characters.
  @IsString()
  @MinLength(12)
  newPassword!: string;
}
