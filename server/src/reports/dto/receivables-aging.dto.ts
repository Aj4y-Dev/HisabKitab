import { ApiProperty } from '@nestjs/swagger';

export class ReceivablesAgingBucketsDto {
  @ApiProperty({ description: 'Unpaid balance aged 0-30 days' })
  current!: number;

  @ApiProperty({ description: 'Unpaid balance aged 31-60 days' })
  days31To60!: number;

  @ApiProperty({ description: 'Unpaid balance aged 61-90 days' })
  days61To90!: number;

  @ApiProperty({ description: 'Unpaid balance aged over 90 days' })
  days90Plus!: number;

  @ApiProperty()
  total!: number;
}

export class ReceivablesAgingRowDto extends ReceivablesAgingBucketsDto {
  @ApiProperty()
  customerId!: string;

  @ApiProperty()
  customerName!: string;
}

export class ReceivablesAgingDto {
  @ApiProperty({ type: [ReceivablesAgingRowDto] })
  customers!: ReceivablesAgingRowDto[];

  @ApiProperty({ type: ReceivablesAgingBucketsDto })
  totals!: ReceivablesAgingBucketsDto;
}
