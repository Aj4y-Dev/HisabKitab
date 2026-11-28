import { IsNumber, IsString, MaxLength } from 'class-validator';

export class RecordSupplierAdjustmentDto {
  @IsNumber({ maxDecimalPlaces: 2 })
  amount!: number; // signed — positive increases what we owe, negative decreases it

  @IsString()
  @MaxLength(500)
  reason!: string; // required — adjustments bypass the normal purchase/payment flow
}
