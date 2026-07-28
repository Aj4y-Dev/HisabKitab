import { IsUUID, MinLength, IsString, IsNotEmpty } from 'class-validator';

export class SetPasswordDto {
  @IsUUID()
  userId!: string;

  @IsString()
  @IsNotEmpty()
  @MinLength(8)
  password!: string;
}
