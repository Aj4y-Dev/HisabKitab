import {
  IsString,
  IsOptional,
  IsUUID,
  IsNumber,
  Min,
  IsDateString,
  MaxLength,
} from 'class-validator';

export class CreateSavingsGoalDto {
  @IsString()
  @MaxLength(255)
  name!: string;

  @IsOptional()
  @IsString()
  type?: string;

  @IsOptional()
  @IsUUID()
  ownerId?: string;

  @IsNumber()
  @Min(0)
  targetAmount!: number;

  @IsOptional()
  @IsDateString()
  expectedDate?: string;
}
