import { Injectable, Logger } from '@nestjs/common';
import { SubscriptionService } from 'src/subscription/subscription.service';

/**
 * Marks subscriptions past expiresAt as EXPIRED, applying any scheduled
 * downgrade (pendingPlanId) instead where one exists — see
 * SubscriptionService.processExpiredSubscription for the actual
 * per-subscription logic and locking. One subscription failing never
 * aborts the batch; it's just retried on the next hourly run.
 */
@Injectable()
export class ExpireSubscriptionsJob {
  private readonly logger = new Logger(ExpireSubscriptionsJob.name);

  constructor(private readonly subscriptionService: SubscriptionService) {}

  async execute(): Promise<number> {
    const ids = await this.subscriptionService.findExpirableSubscriptionIds();

    let processed = 0;
    for (const id of ids) {
      try {
        const outcome =
          await this.subscriptionService.processExpiredSubscription(id);
        if (outcome !== 'skipped') {
          processed++;
        }
      } catch (err) {
        this.logger.error(
          `Failed to process expired subscription ${id}: ${
            err instanceof Error ? err.message : String(err)
          }`,
        );
      }
    }

    return processed;
  }
}
