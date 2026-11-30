import { Type } from 'class-transformer';
import {
  IsArray,
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  Min,
  ValidateNested,
} from 'class-validator';
import { PlanType } from 'src/subscription/enums';
import { EntitlementInputDto } from './entitlement-input.dto';
import { FeatureInputDto } from './feature-input.dto';

export class CreatePlanDto {
  @IsEnum(PlanType)
  type!: PlanType;

  @IsString()
  name!: string;

  @IsNumber()
  @Min(0)
  priceMonthly!: number;

  @IsNumber()
  @Min(0)
  priceYearly!: number;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => EntitlementInputDto)
  entitlements?: EntitlementInputDto[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => FeatureInputDto)
  features?: FeatureInputDto[];
}
