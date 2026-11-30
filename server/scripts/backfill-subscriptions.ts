// See src/main.ts for why this has to be the very first statement.
process.env.TZ = 'UTC';

import { DataSource } from 'typeorm';
import { User } from '../src/auth/entities/auth.entity';
import { RegistrationStatus } from '../src/auth/enums';
import { Plan } from '../src/plans/entities/plan.entity';
import { Subscription } from '../src/subscription/entities/subscription.entity';
import {
  SubscriptionEvent,
  SubscriptionEventType,
} from '../src/subscription/entities/subscription-event.entity';
import { BillingCycle, PlanType, SubscriptionStatus } from '../src/subscription/enums';
import { assertSafeDatabaseTarget } from './lib/db-safety';

/**
 * One-off backfill for accounts that completed registration before the
 * Phase 3 "every signup gets a subscription" change existed, so they
 * have no Subscription row at all. EntitlementGuard/FeatureGuard fail
 * closed (403 NO_SUBSCRIPTION) for exactly these accounts — this script
 * gives each one the subscription it would have gotten had Phase 3
 * existed at signup time:
 *   - created within the last 14 days -> a FREE-plan TRIAL expiring
 *     14 days from THEIR createdAt (same math as
 *     SubscriptionService.createInitialSubscription), not from today.
 *   - older than that -> an ACTIVE FREE-plan subscription with a
 *     far-future expiry (Free has no real expiry concept; this just
 *     keeps it out of the "expired" branch EntitlementService uses for
 *     real paid-plan lapses).
 *
 * Idempotent: only selects users with zero Subscription rows, so
 * re-running after a successful --execute finds nothing left to do.
 *
 * Dry-run by default — prints exactly what it would create and exits
 * without writing anything. Pass --execute to actually write.
 *
 * Usage:
 *   node -r ts-node/register -r tsconfig-paths/register scripts/backfill-subscriptions.ts [--execute] [--confirm]
 */

const FAR_FUTURE_YEARS = 100;

async function main() {
  process.loadEnvFile('.env');
  assertSafeDatabaseTarget(process.env.DATABASE_URL, 'backfill-subscriptions');

  const execute = process.argv.includes('--execute');

  const dataSource = new DataSource({
    type: 'postgres',
    url: process.env.DATABASE_URL,
    // User has relations into most of the schema (businesses,
    // staffMemberships, etc.) — load every entity like data-source.ts
    // does, rather than an explicit list that'd be missing targets.
    entities: [__dirname + '/../src/**/*.entity{.ts,.js}'],
  });
  await dataSource.initialize();

  const freePlan = await dataSource
    .getRepository(Plan)
    .findOneOrFail({ where: { type: PlanType.FREE } });

  const usersWithoutSubscription: Array<{ id: string; createdAt: Date }> =
    await dataSource
      .getRepository(User)
      .createQueryBuilder('user')
      .leftJoin(Subscription, 'sub', 'sub.accountId = user.id')
      .where('user.registrationStatus = :status', {
        status: RegistrationStatus.COMPLETED,
      })
      .andWhere('sub.id IS NULL')
      .select(['user.id AS id', 'user.createdAt AS "createdAt"'])
      .getRawMany();

  const now = new Date();
  const trialCutoff = new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000);

  let trialCount = 0;
  let freeCount = 0;

  console.log(
    `[backfill-subscriptions] Found ${usersWithoutSubscription.length} completed-registration user(s) with no subscription.`,
  );

  for (const user of usersWithoutSubscription) {
    const isRecent = user.createdAt >= trialCutoff;
    if (isRecent) {
      trialCount++;
    } else {
      freeCount++;
    }
    console.log(
      `  ${user.id} (created ${user.createdAt.toISOString()}) -> ${
        isRecent ? 'FREE trial (14d from signup)' : 'FREE active (backfill)'
      }`,
    );
  }

  console.log(
    `[backfill-subscriptions] Summary: ${trialCount} trial, ${freeCount} plain-free, ${usersWithoutSubscription.length} total.`,
  );

  if (!execute) {
    console.log(
      '[backfill-subscriptions] Dry run only — no rows written. Re-run with --execute to apply.',
    );
    await dataSource.destroy();
    return;
  }

  await dataSource.transaction(async (manager) => {
    const subscriptionRepo = manager.getRepository(Subscription);
    const eventRepo = manager.getRepository(SubscriptionEvent);

    for (const user of usersWithoutSubscription) {
      const isRecent = user.createdAt >= trialCutoff;

      const trialEnd = new Date(user.createdAt);
      trialEnd.setDate(trialEnd.getDate() + 14);

      const farFuture = new Date(user.createdAt);
      farFuture.setFullYear(farFuture.getFullYear() + FAR_FUTURE_YEARS);

      const subscription = await subscriptionRepo.save(
        subscriptionRepo.create({
          accountId: user.id,
          planId: freePlan.id,
          billingCycle: BillingCycle.MONTHLY,
          status: isRecent ? SubscriptionStatus.TRIAL : SubscriptionStatus.ACTIVE,
          startsAt: user.createdAt,
          expiresAt: isRecent ? trialEnd : farFuture,
        }),
      );

      await eventRepo.save(
        eventRepo.create({
          subscriptionId: subscription.id,
          accountId: user.id,
          eventType: isRecent
            ? SubscriptionEventType.TRIAL_STARTED
            : SubscriptionEventType.PLAN_CHANGED,
          fromPlanId: null,
          toPlanId: freePlan.id,
          metadata: {
            backfill: true,
            reason: 'pre-phase3-signup-missing-subscription',
            ...(isRecent ? { trialDays: 14 } : {}),
          },
        }),
      );
    }
  });

  console.log(
    `[backfill-subscriptions] Done. Created ${trialCount} trial + ${freeCount} plain-free subscriptions (${usersWithoutSubscription.length} total).`,
  );

  await dataSource.destroy();
}

main().catch((err) => {
  console.error('Backfill failed:', err);
  process.exit(1);
});
