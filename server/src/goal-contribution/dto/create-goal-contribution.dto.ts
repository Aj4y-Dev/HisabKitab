import {
  IsUUID,
  IsNumber,
  IsPositive,
  IsOptional,
  IsDateString,
} from 'class-validator';

export class CreateGoalContributionDto {
  @IsUUID()
  memberId!: string;

  @IsNumber()
  @IsPositive()
  amount!: number;

  @IsOptional()
  @IsDateString()
  date?: string; // defaults to now if omitted
}
