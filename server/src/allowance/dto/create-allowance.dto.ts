import {
  IsUUID,
  IsNumber,
  Min,
  IsEnum,
  IsOptional,
  IsDateString,
} from 'class-validator';
import { AllowancePeriod } from '../entities/allowance.entity';

export class CreateAllowanceDto {
  @IsUUID()
  childId!: string;

  @IsUUID()
  parentId!: string;

  @IsNumber()
  @Min(0)
  amount!: number;

  @IsEnum(AllowancePeriod)
  period!: AllowancePeriod;

  @IsOptional()
  @IsNumber()
  @Min(0)
  spendingLimit?: number;

  @IsDateString()
  startDate!: string;
}
