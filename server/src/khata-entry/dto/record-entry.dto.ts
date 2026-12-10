import {
  IsNumber,
  IsPositive,
  IsOptional,
  IsUUID,
  IsString,
} from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

export class RecordEntryDto {
  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  amount!: number;

  @ApiPropertyOptional({
    description:
      'Free-form reference id. For POST .../khata/payment specifically: ' +
      'when this resolves to an invoice id on the same business, the ' +
      "payment is also applied to that invoice's amountPaid/status " +
      '(ISSUED/PARTIALLY_PAID -> PARTIALLY_PAID or PAID), atomically with ' +
      'the khata entry it produces.',
  })
  @IsOptional()
  @IsUUID()
  referenceId?: string;

  @IsOptional()
  @IsString()
  notes?: string;
}
