import { ApiProperty } from '@nestjs/swagger';

export class PayableSupplierRowDto {
  @ApiProperty()
  supplierId!: string;

  @ApiProperty()
  supplierName!: string;

  @ApiProperty({
    description: "Supplier's maintained ledger balance (Supplier.outstanding)",
  })
  outstanding!: number;
}

export class PayablesBySupplierDto {
  @ApiProperty({ type: [PayableSupplierRowDto] })
  suppliers!: PayableSupplierRowDto[];

  @ApiProperty()
  total!: number;
}
