import {
  IsUUID,
  IsOptional,
  IsString,
  IsNumber,
  Min,
  Max,
  IsDateString,
  MaxLength,
} from 'class-validator';

export class CreateLoanDto {
  @IsOptional()
  @IsUUID()
  memberId?: string;

  @IsString()
  @MaxLength(100)
  type!: string;

  @IsOptional()
  @IsString()
  lender?: string;

  @IsNumber()
  @Min(0)
  principal!: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  interestRate?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  emiAmount?: number;

  @IsOptional()
  @IsDateString()
  dueDate?: string;
}
