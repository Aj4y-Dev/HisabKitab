import { IsEnum, IsString, IsNotEmpty } from 'class-validator';
import { TenantType } from '../enums';

export class ChoosePlanDto {
  // See VerifyOtpDto — signed registration token, not a raw userId.
  @IsString()
  @IsNotEmpty()
  registrationToken!: string;

  @IsEnum(TenantType)
  tenantType!: TenantType;
}
