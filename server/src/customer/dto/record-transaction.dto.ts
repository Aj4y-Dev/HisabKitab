import { IsNumber, IsPositive } from 'class-validator';

export class RecordTransactionDto {
  @IsNumber()
  @IsPositive()
  amount!: number;
}
