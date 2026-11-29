import { IsString, MinLength } from 'class-validator';

export class AdminChangePasswordDto {
  @IsString()
  currentPassword!: string;

  // Rule: admin passwords are at least 12 characters.
  @IsString()
  @MinLength(12)
  newPassword!: string;
}
