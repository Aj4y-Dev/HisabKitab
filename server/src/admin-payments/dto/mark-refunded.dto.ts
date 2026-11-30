import {
  IsBoolean,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

export class MarkRefundedDto {
  @IsString()
  @MinLength(1)
  @MaxLength(500)
  reason!: string;

  // By default, refunding also ends the subscription's current period
  // (falls back to Free immediately). Pass true to refund the money
  // (noted for the merchant dashboard — see docs/payments-manual-test.md)
  // without touching the account's access.
  @IsOptional()
  @IsBoolean()
  keepAccess?: boolean;
}
