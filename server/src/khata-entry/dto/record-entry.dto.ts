import {
  IsNumber,
  IsPositive,
  IsOptional,
  IsUUID,
  IsString,
} from 'class-validator';

export class RecordEntryDto {
  @IsNumber()
  @IsPositive()
  amount!: number;

  @IsOptional()
  @IsUUID()
  referenceId?: string;

  @IsOptional()
  @IsString()
  notes?: string;
}
