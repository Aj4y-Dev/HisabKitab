import {
  IsUUID,
  IsOptional,
  IsString,
  IsNumber,
  Min,
  IsDateString,
  IsEnum,
  IsBoolean,
  IsArray,
  ValidateIf,
  ArrayMinSize,
} from 'class-validator';
import { FamilyExpensePaymentMethod } from '../entities/family-expense.entity';

export class CreateFamilyExpenseDto {
  @IsOptional()
  @IsUUID()
  memberId?: string;

  @IsNumber()
  @Min(0)
  amount!: number;

  @IsOptional()
  @IsString()
  category?: string;

  @IsDateString()
  date!: string;

  @IsOptional()
  @IsEnum(FamilyExpensePaymentMethod)
  paymentMethod?: FamilyExpensePaymentMethod;

  @IsOptional()
  @IsBoolean()
  isShared?: boolean;

  // Only meaningful (and required) when isShared is true — enforced below
  @ValidateIf((dto) => dto.isShared === true)
  @IsArray()
  @ArrayMinSize(1)
  @IsUUID('4', { each: true })
  sharedWith?: string[];

  @IsOptional()
  @IsString()
  notes?: string;
}
