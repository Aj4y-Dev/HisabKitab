import { IsNumber, IsPositive } from 'class-validator';

export class RecordLoanPaymentDto {
  @IsNumber()
  @IsPositive()
  amount!: number;
}
