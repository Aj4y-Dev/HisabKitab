import {
  IsUUID,
  IsOptional,
  IsNumber,
  Min,
  IsEnum,
  IsString,
  IsArray,
  ValidateNested,
  IsInt,
  IsPositive,
  ArrayMinSize,
} from 'class-validator';
import { Type } from 'class-transformer';
import { PaymentMethod } from 'src/invoice/entities/invoice.entity';

export class CreateInvoiceItemDto {
  @IsUUID()
  productId!: string;

  @IsInt()
  @IsPositive()
  quantity!: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  discount?: number; // manual per-line discount, e.g. staff knocking a few rupees off one item
}

export class CreateInvoiceDto {
  @IsOptional()
  @IsUUID()
  customerId?: string;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => CreateInvoiceItemDto)
  items!: CreateInvoiceItemDto[];

  @IsOptional()
  @IsNumber()
  @Min(0)
  invoiceDiscount?: number; // additional flat discount applied at the invoice level, on top of line discounts

  @IsEnum(PaymentMethod)
  paymentMethod!: PaymentMethod;

  @IsOptional()
  @IsString()
  notes?: string;
}
