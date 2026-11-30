import { IsEnum, IsUUID } from 'class-validator';
import { BillingCycle } from 'src/subscription/enums';
import { PaymentGateway } from '../enums';

// Deliberately has no `amount` field — see PaymentsService.checkout,
// which computes the amount server-side from the plans table. The
// global ValidationPipe's forbidNonWhitelisted rejects any request body
// that tries to add one anyway.
export class CreateCheckoutDto {
  @IsUUID()
  planId!: string;

  @IsEnum(BillingCycle)
  billingCycle!: BillingCycle;

  @IsEnum(PaymentGateway)
  gateway!: PaymentGateway;
}
