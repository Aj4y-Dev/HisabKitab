import { ApiProperty } from '@nestjs/swagger';
import { PaymentGateway } from '../enums';

export class CheckoutEsewaFieldsDto {
  @ApiProperty()
  formUrl!: string;

  @ApiProperty({ type: Object, additionalProperties: { type: 'string' } })
  fields!: Record<string, string>;
}

export class CheckoutKhaltiDto {
  @ApiProperty()
  paymentUrl!: string;
}

// Mirrors PaymentsService.CheckoutResult exactly — that's a plain
// interface (not a class), which the Swagger plugin can't introspect.
export class CheckoutResponseDto {
  @ApiProperty()
  paymentId!: string;

  @ApiProperty()
  orderId!: string;

  @ApiProperty({ enum: PaymentGateway })
  gateway!: PaymentGateway;

  @ApiProperty()
  amount!: number;

  @ApiProperty()
  currency!: string;

  @ApiProperty({
    required: false,
    description:
      'Shown to the user before they\'re redirected to the gateway, e.g. "Your remaining days on the current plan won\'t carry over."',
  })
  warning?: string;

  @ApiProperty({ required: false, type: CheckoutEsewaFieldsDto })
  esewa?: CheckoutEsewaFieldsDto;

  @ApiProperty({ required: false, type: CheckoutKhaltiDto })
  khalti?: CheckoutKhaltiDto;
}
