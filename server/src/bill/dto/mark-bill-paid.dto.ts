import { IsUUID } from 'class-validator';

export class MarkBillPaidDto {
  @IsUUID()
  paidBy!: string;
}
