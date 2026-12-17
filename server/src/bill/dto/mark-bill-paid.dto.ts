import {
  IsUUID,
  IsOptional,
  IsNumber,
  Min,
  IsDateString,
  IsEnum,
} from 'class-validator';
import { FamilyExpensePaymentMethod } from 'src/family-expense/entities/family-expense.entity';

// backend-gaps.md #32: the mark-paid dialog also collects amount (prefilled
// from the bill, editable), date, and method — all optional here, each
// defaulting (amount -> the bill's own amount, date -> today, method ->
// null) when omitted, matching BillService.markAsPaid's fallback logic.
export class MarkBillPaidDto {
  @IsUUID()
  paidBy!: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  amount?: number;

  @IsOptional()
  @IsDateString()
  date?: string;

  @IsOptional()
  @IsEnum(FamilyExpensePaymentMethod)
  method?: FamilyExpensePaymentMethod;
}
