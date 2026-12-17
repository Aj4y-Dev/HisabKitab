import { ApiProperty } from '@nestjs/swagger';
import { PaymentStatus } from '../enums';

export class CheckStatusResponseDto {
  @ApiProperty({ enum: PaymentStatus })
  status!: PaymentStatus;

  @ApiProperty()
  success!: boolean;
}
