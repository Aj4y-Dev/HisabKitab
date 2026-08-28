import {
  IsString,
  IsOptional,
  IsUrl,
  MaxLength,
  IsEnum,
} from 'class-validator';
import { PrivacyMode } from '../entities/family.entity';

export class CreateFamilyDto {
  @IsString()
  @MaxLength(255)
  name!: string;

  @IsOptional()
  @IsUrl()
  photoUrl?: string;

  @IsOptional()
  @IsString()
  country?: string;

  @IsOptional()
  @IsString()
  currency?: string;

  @IsOptional()
  @IsString()
  timezone?: string;

  @IsOptional()
  @IsString()
  language?: string;

  @IsOptional()
  @IsString()
  address?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsEnum(PrivacyMode)
  privacyMode?: PrivacyMode;
}
