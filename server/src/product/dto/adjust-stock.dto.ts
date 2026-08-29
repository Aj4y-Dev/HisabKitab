import { IsInt, IsPositive, IsOptional, IsString } from 'class-validator';

export class AdjustStockDto {
  @IsInt()
  @IsPositive()
  quantity!: number;

  @IsOptional()
  @IsString()
  reason?: string; // e.g. "damaged", "manual recount" — not persisted yet, see note below
}
