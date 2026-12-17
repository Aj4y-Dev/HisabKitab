import { ApiProperty } from '@nestjs/swagger';

export class ProductCostSummaryRowDto {
  @ApiProperty()
  productId!: string;

  @ApiProperty()
  productName!: string;

  @ApiProperty()
  avgUnitCost!: number;

  @ApiProperty()
  totalQuantityPurchased!: number;
}
