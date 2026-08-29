import {
  IsUUID,
  IsDateString,
  IsNumber,
  Min,
  IsOptional,
  IsEnum,
  IsArray,
  ValidateNested,
  IsInt,
  IsPositive,
  ArrayMinSize,
} from 'class-validator';
import { Type } from 'class-transformer';
import { PurchasePaymentStatus } from '../entities/purchase.entity';

export class CreatePurchaseItemDto {
  @IsUUID()
  productId!: string;

  @IsInt()
  @IsPositive()
  quantity!: number;

  @IsNumber()
  @Min(0)
  unitCost!: number; // what the supplier actually charged — entered by staff, not derived
}

export class CreatePurchaseDto {
  @IsUUID()
  supplierId!: string;

  @IsDateString()
  purchaseDate!: string;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => CreatePurchaseItemDto)
  items!: CreatePurchaseItemDto[];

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
