import { IsString, MaxLength, MinLength } from 'class-validator';

export class MarkRefundedDto {
  @IsString()
  @MinLength(1)
  @MaxLength(500)
  reason!: string;
}
