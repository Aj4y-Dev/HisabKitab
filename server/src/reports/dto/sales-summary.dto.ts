import { ApiProperty } from '@nestjs/swagger';

export class SalesSummaryBucketDto {
  @ApiProperty({
    description: 'Bucket start, ISO 8601 (day/week/month boundary per groupBy)',
  })
  period!: string;

  @ApiProperty()
  cash!: number;

  @ApiProperty()
  credit!: number;

  @ApiProperty()
  total!: number;

  @ApiProperty()
  invoiceCount!: number;
}

export class SalesSummaryDto {
  @ApiProperty({ type: [SalesSummaryBucketDto] })
  buckets!: SalesSummaryBucketDto[];
}
