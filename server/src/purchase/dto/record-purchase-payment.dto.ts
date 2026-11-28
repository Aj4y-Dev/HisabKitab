import { IsNumber, IsPositive } from 'class-validator';

export class RecordPurchasePaymentDto {
  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  amount!: number;
}
