import {
  IsString,
  IsNumber,
  Min,
  IsEnum,
  IsDateString,
  MaxLength,
} from 'class-validator';
import { BillFrequency } from '../entities/bill.entity';

export class CreateBillDto {
  @IsString()
  @MaxLength(255)
  name!: string;

  @IsNumber()
  @Min(0)
  amount!: number;

  @IsEnum(BillFrequency)
  frequency!: BillFrequency;

  @IsDateString()
  dueDate!: string;
}
