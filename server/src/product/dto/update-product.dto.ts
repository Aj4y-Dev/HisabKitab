import { PartialType, OmitType } from '@nestjs/mapped-types';
import { CreateProductDto } from './create-product.dto';

// currentStock excluded — that field only moves through
// recordStockIn/recordStockOut for the same atomicity reasons as
// Customer/Supplier `outstanding`.
export class UpdateProductDto extends PartialType(
  OmitType(CreateProductDto, ['currentStock'] as const),
) {}
