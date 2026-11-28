import {
  IsUUID,
  IsDateString,
  IsNumber,
  Min,
  IsOptional,
  IsArray,
  ValidateNested,
  IsInt,
  IsPositive,
  ArrayMinSize,
} from 'class-validator';
import { Type } from 'class-transformer';

export class CreatePurchaseItemDto {
  @IsUUID()
  productId!: string;

  @IsInt()
  @IsPositive()
  quantity!: number;

  @IsNumber({ maxDecimalPlaces: 2 })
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
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  tax?: number;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  discount?: number;

  // paymentStatus is deliberately NOT accepted here — it's always
  // computed server-side (UNPAID unless an initial payment is given).
  // A client could otherwise create a purchase marked PAID/skip-the-debt
  // while never actually posting anything to the supplier ledger.
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  initialPaymentAmount?: number;
}
