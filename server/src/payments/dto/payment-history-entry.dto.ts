import { BillingCycle } from 'src/subscription/enums';
import { PaymentGateway, PaymentStatus } from '../enums';

// Response shape for GET /subscription/payments(/:id) — plain class (no
// class-validator decorators needed, never a request body), same
// convention as SubscriptionMeResponseDto.
export class PaymentHistoryEntryDto {
  id!: string;
  orderId!: string;
  planId!: string;
  planName!: string;
  billingCycle!: BillingCycle;
  gateway!: PaymentGateway;
  amount!: number;
  status!: PaymentStatus;
  failureReason!: string | null;
  createdAt!: Date;
  completedAt!: Date | null;
}

export class PaymentHistoryMetaDto {
  page!: number;
  limit!: number;
  total!: number;
}

export class PaginatedPaymentHistoryDto {
  data!: PaymentHistoryEntryDto[];
  meta!: PaymentHistoryMetaDto;
}
