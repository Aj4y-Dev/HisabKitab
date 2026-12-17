import { ApiProperty } from '@nestjs/swagger';

export class ProductPerformanceRowDto {
  @ApiProperty()
  productId!: string;

  @ApiProperty()
  productName!: string;

  @ApiProperty()
  unitsSold!: number;

  @ApiProperty()
  revenue!: number;
}

export class ProductPerformanceDto {
  @ApiProperty({
    type: [ProductPerformanceRowDto],
    description:
      'Every active product, including ones with zero sales in range',
  })
  products!: ProductPerformanceRowDto[];

  @ApiProperty({ type: [ProductPerformanceRowDto] })
  topMovers!: ProductPerformanceRowDto[];

  @ApiProperty({
    type: [ProductPerformanceRowDto],
    description: 'Lowest-revenue products, zero-sold ones first',
  })
  slowMovers!: ProductPerformanceRowDto[];
}
