import {
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  MinLength,
} from 'class-validator';

export class OverrideSubscriptionDto {
  @IsOptional()
  @IsUUID()
  planId?: string;

  @IsOptional()
  @IsISO8601()
  expiresAt?: string;

  @IsString()
  @MinLength(1)
  reason!: string;
}
