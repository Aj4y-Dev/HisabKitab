import { IsOptional, IsString, MaxLength } from 'class-validator';

export class SoftDeleteAccountDto {
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}
