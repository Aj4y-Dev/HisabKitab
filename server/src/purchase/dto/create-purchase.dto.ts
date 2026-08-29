import {
  IsUUID,
  IsDateString,
  IsNumber,
  Min,
  IsOptional,
  IsEnum,
} from 'class-validator';
import { PurchasePaymentStatus } from '../entities/purchase.entity';

export class CreatePurchaseDto {
  @IsUUID()
  supplierId!: string;

  @IsDateString()
  purchaseDate!: string;

  @IsNumber()
  @Min(0)
  subtotal!: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  tax?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  discount?: number;

  @IsOptional()
  @IsEnum(PurchasePaymentStatus)
  paymentStatus?: PurchasePaymentStatus;
}
