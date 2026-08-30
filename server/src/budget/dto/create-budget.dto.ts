import {
  IsUUID,
  IsOptional,
  IsString,
  IsNumber,
  Min,
  IsEnum,
  IsDateString,
} from 'class-validator';
import { BudgetPeriod } from '../entities/budget.entity';

export class CreateBudgetDto {
  @IsOptional()
  @IsUUID()
  memberId?: string;

  @IsOptional()
  @IsString()
  category?: string;

  @IsNumber()
  @Min(0)
  limitAmount!: number;

  @IsEnum(BudgetPeriod)
  period!: BudgetPeriod;

  @IsDateString()
  startDate!: string;

  @IsOptional()
  @IsDateString()
  endDate?: string;
}
