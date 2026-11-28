import { IsString, IsNotEmpty, Length } from 'class-validator';

export class VerifyOtpDto {
  // Signed, short-lived token issued by /auth/register (or /resend-otp) —
  // NOT a raw userId. Proves the caller is the one who just registered
  // this email, instead of trusting a client-supplied id.
  @IsString()
  @IsNotEmpty()
  registrationToken!: string;

  @Length(6, 6)
  otp!: string;
}
