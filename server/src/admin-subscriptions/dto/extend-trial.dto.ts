import { IsInt, IsString, Min, MinLength } from 'class-validator';
import { Type } from 'class-transformer';

export class ExtendTrialDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  days!: number;

  @IsString()
  @MinLength(1)
  reason!: string;
}
