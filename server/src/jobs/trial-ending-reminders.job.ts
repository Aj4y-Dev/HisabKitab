import { Injectable, Logger } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { Subscription } from 'src/subscription/entities/subscription.entity';
import { SubscriptionStatus } from 'src/subscription/enums';
import { TrialReminderSent } from './entities/trial-reminder-sent.entity';
import { NotificationsService } from 'src/notifications/notifications.service';

const REMINDER_DAYS = [3, 1];

/**
 * Notifies the owner of every TRIAL subscription expiring in exactly 3
 * or 1 day(s), once each — TrialReminderSent's unique constraint on
 * (subscriptionId, daysBeforeExpiry) is the actual dedup guard, so a
 * manual re-run or an overlapping schedule can never send the same
 * reminder twice.
 */
@Injectable()
export class TrialEndingRemindersJob {
  private readonly logger = new Logger(TrialEndingRemindersJob.name);

  constructor(
    @InjectRepository(Subscription)
    private readonly subscriptionRepo: Repository<Subscription>,
    @InjectRepository(TrialReminderSent)
    private readonly reminderRepo: Repository<TrialReminderSent>,
    @InjectDataSource()
    private readonly dataSource: DataSource,
    private readonly notificationsService: NotificationsService,
  ) {}

  private dayRange(daysFromNow: number): { start: Date; end: Date } {
    const start = new Date();
    start.setUTCDate(start.getUTCDate() + daysFromNow);
    start.setUTCHours(0, 0, 0, 0);
    const end = new Date(start);
    end.setUTCDate(end.getUTCDate() + 1);
    return { start, end };
  }

  async execute(): Promise<number> {
    let sent = 0;

    for (const daysBeforeExpiry of REMINDER_DAYS) {
      const { start, end } = this.dayRange(daysBeforeExpiry);

      const subscriptions = await this.subscriptionRepo
        .createQueryBuilder('sub')
        .where('sub.status = :status', { status: SubscriptionStatus.TRIAL })
        .andWhere('sub.expiresAt >= :start', { start })
        .andWhere('sub.expiresAt < :end', { end })
        .getMany();

      for (const subscription of subscriptions) {
        // A purged account's subscription keeps its row (anonymized)
        // but accountId is nulled — nobody left to remind.
        if (!subscription.accountId) {
          continue;
        }
        try {
          const didSend = await this.dataSource.transaction(async (manager) => {
            const reminderRepo = manager.getRepository(TrialReminderSent);
            const existing = await reminderRepo.findOne({
              where: {
                subscriptionId: subscription.id,
                daysBeforeExpiry,
              },
            });
            if (existing) {
              return false;
            }

            await reminderRepo.save(
              reminderRepo.create({
                subscriptionId: subscription.id,
                daysBeforeExpiry,
              }),
            );
            return true;
          });

          if (didSend) {
            await this.notificationsService.create({
              recipientId: subscription.accountId,
              eventType: 'TRIAL_ENDING_REMINDER',
              title: 'Your trial is ending soon',
              body:
                daysBeforeExpiry === 1
                  ? 'Your free trial ends tomorrow. Upgrade now to keep your current limits.'
                  : `Your free trial ends in ${daysBeforeExpiry} days. Upgrade now to keep your current limits.`,
            });
            sent++;
          }
        } catch (err) {
          // Most likely a unique-constraint violation (a concurrent
          // attempt already sent this exact reminder) — not fatal,
          // just logged and skipped so one subscription's failure
          // never aborts the rest of the batch.
          this.logger.error(
            `Failed to send trial reminder for subscription ${subscription.id} (${daysBeforeExpiry}d): ${
              err instanceof Error ? err.message : String(err)
            }`,
          );
        }
      }
    }

    return sent;
  }
}
