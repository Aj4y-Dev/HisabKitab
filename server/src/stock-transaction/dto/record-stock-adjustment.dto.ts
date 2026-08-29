import { IsInt, IsString, MaxLength } from 'class-validator';

export class RecordStockAdjustmentDto {
  @IsInt()
  quantity!: number; // signed — positive increases stock, negative decreases it

  @IsString()
  @MaxLength(500)
  reason!: string; // required — adjustments bypass the normal flow, always explain why
}
