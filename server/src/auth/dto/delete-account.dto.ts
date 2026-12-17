import { IsEmail, IsNotEmpty, IsString } from 'class-validator';

// Typed email confirmation + password re-entry — the two-factor "are
// you sure" gate for the single most destructive self-service action a
// tenant account has.
export class DeleteAccountDto {
  @IsEmail()
  email!: string;

  @IsString()
  @IsNotEmpty()
  password!: string;
}
