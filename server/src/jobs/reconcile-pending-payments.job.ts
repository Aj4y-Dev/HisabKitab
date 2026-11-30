import { Injectable } from '@nestjs/common';
import { PaymentsService } from 'src/payments/payments.service';

/**
 * Re-verifies every PENDING/EXPIRED payment from the last 48h against
 * its gateway — see PaymentsService.reconcilePendingPayments, which
 * already does the actual no-lock-during-HTTP-call work via
 * verifyAndTransition. This class exists only so JobRunnerService has
 * a uniform execute() to call.
 */
@Injectable()
export class ReconcilePendingPaymentsJob {
  constructor(private readonly paymentsService: PaymentsService) {}

  async execute(renew?: () => Promise<void>): Promise<number> {
    const { completed } =
      await this.paymentsService.reconcilePendingPayments(renew);
    return completed;
  }
}
