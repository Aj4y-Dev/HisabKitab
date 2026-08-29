import { IsNumber, IsPositive } from 'class-validator';

export class RecordPurchasePaymentDto {
  @IsNumber()
  @IsPositive()
  amount!: number;
}
