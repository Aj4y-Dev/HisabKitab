import { IsNotEmpty, IsString } from 'class-validator';

export class ReactivateAdminDto {
  @IsString()
  @IsNotEmpty()
  reason!: string;
}
