import {
  IsUUID,
  IsOptional,
  IsString,
  IsNumber,
  Min,
  IsDateString,
} from 'class-validator';

export class CreateFamilyIncomeDto {
  @IsUUID()
  memberId!: string;

  @IsOptional()
  @IsString()
  source?: string;

  @IsNumber()
  @Min(0)
  amount!: number;

  @IsDateString()
  date!: string;

  @IsOptional()
  @IsString()
  category?: string;

  @IsOptional()
  @IsString()
  notes?: string;
}
