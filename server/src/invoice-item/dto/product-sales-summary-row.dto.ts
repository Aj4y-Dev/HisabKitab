import { ApiProperty } from '@nestjs/swagger';

export class ProductSalesSummaryRowDto {
  @ApiProperty()
  productId!: string;

  @ApiProperty()
  productName!: string;

  @ApiProperty()
  totalQuantity!: number;

  @ApiProperty()
  totalRevenue!: number;
}
