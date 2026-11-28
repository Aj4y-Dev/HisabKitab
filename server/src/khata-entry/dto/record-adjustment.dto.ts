import { IsNumber, IsString, MaxLength } from 'class-validator';

export class RecordAdjustmentDto {
  @IsNumber({ maxDecimalPlaces: 2 })
  amount!: number; // signed — positive increases outstanding, negative decreases it

  @IsString()
  @MaxLength(500)
  notes!: string; // required — adjustments bypass the normal sale/payment flow, so always explain why
}
