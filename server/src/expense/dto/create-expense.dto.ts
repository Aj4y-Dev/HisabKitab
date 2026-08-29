import {
  IsString,
  IsOptional,
  IsNumber,
  Min,
  IsDateString,
  IsUrl,
} from 'class-validator';

export class CreateExpenseDto {
  @IsOptional()
  @IsString()
  category?: string;

  @IsNumber()
  @Min(0)
  amount!: number;

  @IsDateString()
  date!: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsUrl()
  attachmentUrl?: string;
}
