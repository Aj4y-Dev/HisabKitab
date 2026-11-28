import { MinLength, IsString, IsNotEmpty } from 'class-validator';

export class SetPasswordDto {
  // See VerifyOtpDto — signed registration token, not a raw userId.
  @IsString()
  @IsNotEmpty()
  registrationToken!: string;

  @IsString()
  @IsNotEmpty()
  @MinLength(8)
  password!: string;
}
