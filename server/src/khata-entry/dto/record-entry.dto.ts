import {
  IsNumber,
  IsPositive,
  IsOptional,
  IsUUID,
  IsString,
} from 'class-validator';

export class RecordEntryDto {
  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  amount!: number;

  @IsOptional()
  @IsUUID()
  referenceId?: string;

  @IsOptional()
  @IsString()
  notes?: string;
}
