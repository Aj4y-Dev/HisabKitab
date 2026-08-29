import { IsInt, IsPositive, IsOptional, IsString } from 'class-validator';

export class RecordStockDto {
  @IsInt()
  @IsPositive()
  quantity!: number;

  @IsOptional()
  @IsString()
  reason?: string;
}
