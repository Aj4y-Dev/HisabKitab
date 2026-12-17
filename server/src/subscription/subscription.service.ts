import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, Repository } from 'typeorm';
import { Subscription } from './entities/subscription.entity';
import {
  SubscriptionEvent,
  SubscriptionEventType,
} from './entities/subscription-event.entity';
import { BillingCycle, SubscriptionStatus } from './enums';
import { CreateSubscriptionDto } from './dto/create-subscription.dto';
import { UpdateSubscriptionDto } from './dto/update-subscription.dto';
import { ScheduleDowngradeDto } from './dto/schedule-downgrade.dto';
import { PlansService } from 'src/plans/plans.service';
import { PlanType } from './enums';
import { NotificationsService } from 'src/notifications/notifications.service';
import { setRelation } from 'src/common/utils/relation.util';

// backend-gaps.md #33: the `scheduledDowngrade` field on GET
// /subscription/me, and the response of POST /subscription/downgrade.
export interface ScheduledDowngradeView {
  planId: string;
  planType: PlanType;
  planName: string;
  billingCycle: BillingCycle;
  effectiveAt: Date;
}

@Injectable()
export class SubscriptionService {
  constructor(
    @InjectRepository(Subscription)
    private readonly subscriptionRepository: Repository<Subscription>,
    @InjectRepository(SubscriptionEvent)
    private readonly eventRepository: Repository<SubscriptionEvent>,
    @InjectDataSource()
    private readonly dataSource: DataSource,
    private readonly plansService: PlansService,
    private readonly notificationsService: NotificationsService,
  ) {}

  private async recordEvent(
    params: {
      subscriptionId: string;
      accountId: string;
      eventType: SubscriptionEventType;
      fromPlanId?: string | null;
      toPlanId?: string | null;
      metadata?: Record<string, unknown> | null;
    },
    manager?: EntityManager,
  ): Promise<void> {
    const repo = manager
      ? manager.getRepository(SubscriptionEvent)
      : this.eventRepository;
    await repo.save(
      repo.create({
        subscriptionId: params.subscriptionId,
        accountId: params.accountId,
        eventType: params.eventType,
        fromPlanId: params.fromPlanId ?? null,
        toPlanId: params.toPlanId ?? null,
        metadata: params.metadata ?? null,
      }),
    );
  }

  /**
   * Called once, right when registration completes (see
   * AuthService.setPassword) — every account gets a 14-day FREE-plan
   * trial automatically. Not reachable a second time for the same
   * account: setPassword only runs once per account (registrationStatus
   * flips to COMPLETED), and create()'s own duplicate check below would
   * reject a second attempt regardless.
   */
  async createInitialSubscription(
    accountId: string,
    manager?: EntityManager,
  ): Promise<Subscription> {
    const repo = manager
      ? manager.getRepository(Subscription)
      : this.subscriptionRepository;

    const freePlan = await this.plansService.findByType(PlanType.FREE);

    const now = new Date();
    const trialEnd = new Date(now);
    trialEnd.setDate(trialEnd.getDate() + 14);

    const subscription = await repo.save(
      repo.create({
        accountId,
        planId: freePlan.id,
        billingCycle: BillingCycle.MONTHLY,
        status: SubscriptionStatus.TRIAL,
        startsAt: now,
        expiresAt: trialEnd,
      }),
    );

    await this.recordEvent(
      {
        subscriptionId: subscription.id,
        accountId,
        eventType: SubscriptionEventType.TRIAL_STARTED,
        toPlanId: freePlan.id,
        metadata: { trialDays: 14 },
      },
      manager,
    );

    return subscription;
  }

  async findByAccount(accountId: string): Promise<Subscription> {
    const subscription = await this.subscriptionRepository.findOne({
      where: { accountId },
      order: { createdAt: 'DESC' },
      relations: { plan: true },
    });

    if (!subscription) {
      throw new NotFoundException('No subscription found for this account');
    }

    return subscription;
  }

  // Platform-admin-only (see PlatformAdminGuard on the controller). A real
  // paid-plan change should come from a verified billing webhook once a
  // payment provider is wired up — TODO: add a BillingWebhookController
  // that calls `upgrade()` after verifying the provider's signature, and
  // stop relying on this endpoint for anything but manual support cases.
  async create(
    accountId: string,
    createSubscriptionDto: CreateSubscriptionDto,
  ): Promise<Subscription> {
    const { planType, billingCycle, startsAt, expiresAt } =
      createSubscriptionDto;

    // Application-level guard against duplicate rows until a DB-level
    // unique constraint on accountId is added via migration (deferred —
    // see audit remediation Phase 2 notes).
    const existing = await this.subscriptionRepository.findOne({
      where: { accountId },
    });
    if (existing) {
      throw new ConflictException('Account already has a subscription');
    }

    const plan = await this.plansService.findByType(planType);

    const subscription = await this.subscriptionRepository.save(
      this.subscriptionRepository.create({
        accountId,
        planId: plan.id,
        billingCycle,
        startsAt,
        expiresAt,
      }),
    );

    await this.recordEvent({
      subscriptionId: subscription.id,
      accountId,
      eventType: SubscriptionEventType.PLAN_CHANGED,
      toPlanId: plan.id,
    });

    return subscription;
  }

  // TODO: once a payment provider exists, this should only be called from
  // a verified billing webhook handler (or, as now, a platform admin's
  // manual override — see PlatformAdminGuard on the controller). Never
  // expose planType/billingCycle fields on an end-user-reachable endpoint.
  async upgrade(
    accountId: string,
    updateSubscriptionDto: UpdateSubscriptionDto,
  ): Promise<Subscription> {
    const { planType, billingCycle, startsAt, expiresAt } =
      updateSubscriptionDto;

    const subscription = await this.findByAccount(accountId);
    const previousPlanId = subscription.planId;

    if (planType) {
      const plan = await this.plansService.findByType(planType);
      // See docs/backend-overview.md's "Changing a relation" convention
      // — `subscription` was fetched above (findByAccount) with
      // `relations: { plan: true }`, so a scalar-only `planId` write
      // would be silently ignored by save() in favor of the stale
      // `plan` relation.
      setRelation(subscription, 'plan', 'planId', plan);
    }
    if (billingCycle) subscription.billingCycle = billingCycle;
    if (startsAt) subscription.startsAt = new Date(startsAt);
    if (expiresAt) subscription.expiresAt = new Date(expiresAt);

    subscription.status = SubscriptionStatus.ACTIVE;

    const saved = await this.subscriptionRepository.save(subscription);

    if (saved.planId !== previousPlanId) {
      await this.recordEvent({
        subscriptionId: saved.id,
        accountId,
        eventType: SubscriptionEventType.PLAN_CHANGED,
        fromPlanId: previousPlanId,
        toPlanId: saved.planId,
      });
    }

    return saved;
  }

  async cancel(accountId: string): Promise<Subscription> {
    const subscription = await this.findByAccount(accountId);

    if (subscription.status === SubscriptionStatus.CANCELLED) {
      throw new BadRequestException('Subscription already cancelled');
    }

    subscription.status = SubscriptionStatus.CANCELLED;
    const saved = await this.subscriptionRepository.save(subscription);

    await this.recordEvent({
      subscriptionId: saved.id,
      accountId,
      eventType: SubscriptionEventType.CANCELLED,
    });

    return saved;
  }

  /**
   * backend-gaps.md #33: POST /subscription/downgrade — schedules a
   * plan change for the CURRENT period's end rather than charging
   * immediately. Reuses the exact `pendingPlanId`/`pendingBillingCycle`
   * fields `activateFromPayment`'s own downgrade branch and
   * `processExpiredSubscription` already read/apply at natural expiry
   * (see those methods and the entity's own comment) — this is just a
   * direct, no-payment-needed entry point into the same mechanism,
   * since going to a cheaper plan has nothing to charge for up front.
   * Refuses a same-or-pricier target (that's what checkout/upgrade is
   * for) — this endpoint exists specifically so a downgrade never
   * requires a gateway round trip.
   */
  async scheduleDowngrade(
    accountId: string,
    dto: ScheduleDowngradeDto,
  ): Promise<{
    message: string;
    scheduledDowngrade: ScheduledDowngradeView;
  }> {
    const subscription = await this.findByAccount(accountId);
    const newPlan = await this.plansService.findById(dto.planId);

    const changeType = await this.classifyPlanChange(
      subscription.planId,
      newPlan.id,
    );
    if (changeType !== 'downgrade') {
      throw new BadRequestException(
        'This plan is not cheaper than your current one — use checkout to upgrade or renew instead.',
      );
    }

    subscription.pendingPlanId = newPlan.id;
    subscription.pendingBillingCycle = dto.billingCycle;
    const saved = await this.subscriptionRepository.save(subscription);

    await this.recordEvent({
      subscriptionId: saved.id,
      accountId,
      eventType: SubscriptionEventType.PLAN_CHANGED,
      fromPlanId: subscription.planId,
      toPlanId: newPlan.id,
      metadata: { reason: 'downgrade_scheduled' },
    });

    return {
      message: `Your plan will change to ${newPlan.name} on ${saved.expiresAt.toISOString().slice(0, 10)}.`,
      scheduledDowngrade: {
        planId: newPlan.id,
        planType: newPlan.type,
        planName: newPlan.name,
        billingCycle: dto.billingCycle,
        effectiveAt: saved.expiresAt,
      },
    };
  }

  /** backend-gaps.md #33: POST /subscription/downgrade/cancel — undoes a scheduled downgrade. */
  async cancelScheduledDowngrade(
    accountId: string,
  ): Promise<{ message: string }> {
    const subscription = await this.findByAccount(accountId);

    if (!subscription.pendingPlanId) {
      throw new BadRequestException(
        'There is no scheduled downgrade to cancel.',
      );
    }

    const previousPendingPlanId = subscription.pendingPlanId;
    subscription.pendingPlanId = null;
    subscription.pendingBillingCycle = null;
    const saved = await this.subscriptionRepository.save(subscription);

    await this.recordEvent({
      subscriptionId: saved.id,
      accountId,
      eventType: SubscriptionEventType.PLAN_CHANGED,
      fromPlanId: previousPendingPlanId,
      toPlanId: subscription.planId,
      metadata: { reason: 'downgrade_cancelled' },
    });

    return { message: 'Scheduled downgrade cancelled.' };
  }

  /** backend-gaps.md #33: the `scheduledDowngrade` field on GET /subscription/me. */
  async getScheduledDowngrade(
    subscription: Subscription,
  ): Promise<ScheduledDowngradeView | null> {
    if (!subscription.pendingPlanId || !subscription.pendingBillingCycle) {
      return null;
    }
    const plan = await this.plansService.findById(subscription.pendingPlanId);
    return {
      planId: plan.id,
      planType: plan.type,
      planName: plan.name,
      billingCycle: subscription.pendingBillingCycle,
      effectiveAt: subscription.expiresAt,
    };
  }

  /**
   * Called only from AdminPaymentsService.markRefunded when the admin
   * did NOT pass keepAccess:true. Ends the current paid period right
   * now — expiresAt is pulled to the present (never pushed later, in
   * case it's already in the past) — so the account falls back to Free
   * immediately via the same live EntitlementService.getEffectivePlan
   * fallback every other expiry uses, not a separate code path. Any
   * scheduled downgrade is cleared too, since the period it was meant
   * to apply at no longer exists. planId itself is left as-is — it's
   * the historical record of what was actually paid for and refunded.
   */
  async endPeriodForRefund(
    accountId: string,
    reason: string,
    manager: EntityManager,
  ): Promise<Subscription> {
    const subscriptionRepo = manager.getRepository(Subscription);
    const eventRepo = manager.getRepository(SubscriptionEvent);

    const subscription = await subscriptionRepo.findOne({
      where: { accountId },
      order: { createdAt: 'DESC' },
      lock: { mode: 'pessimistic_write' },
    });
    if (!subscription) {
      throw new NotFoundException('No subscription found for this account');
    }

    const now = new Date();
    if (subscription.expiresAt.getTime() > now.getTime()) {
      subscription.expiresAt = now;
    }
    subscription.pendingPlanId = null;
    subscription.pendingBillingCycle = null;

    const saved = await subscriptionRepo.save(subscription);

    await eventRepo.save(
      eventRepo.create({
        subscriptionId: saved.id,
        accountId,
        eventType: SubscriptionEventType.EXPIRED,
        fromPlanId: saved.planId,
        toPlanId: null,
        metadata: { reason: 'refund', refundReason: reason },
      }),
    );

    return saved;
  }

  /**
   * Called only from PaymentsService.verifyAndTransition, inside the same
   * transaction that marks the Payment row COMPLETED — never reachable
   * from any client-facing endpoint. Renewal math: if the account's
   * current expiresAt is still in the future, the new period starts
   * from THAT date (extends it), not from now — paying early never
   * shortens what was already paid for. Only once expiresAt has already
   * passed does the new period start from now.
   */
  /**
   * Classifies a plan change by comparing priceMonthly as the tier
   * indicator (plan tiers are monotonic — free < basic < pro <
   * enterprise — regardless of which billingCycle was actually
   * purchased), and reports whether a checkout for `newPlanId` would be
   * a renewal, upgrade, or downgrade relative to `currentPlanId`. Used
   * both by activateFromPayment (to decide what actually happens) and
   * by PaymentsService.checkout (to warn the frontend up front).
   */
  async classifyPlanChange(
    currentPlanId: string,
    newPlanId: string,
  ): Promise<'renewal' | 'upgrade' | 'downgrade'> {
    if (currentPlanId === newPlanId) {
      return 'renewal';
    }
    const [currentPlan, newPlan] = await Promise.all([
      this.plansService.findById(currentPlanId),
      this.plansService.findById(newPlanId),
    ]);
    return Number(newPlan.priceMonthly) > Number(currentPlan.priceMonthly)
      ? 'upgrade'
      : 'downgrade';
  }

  private addBillingPeriod(date: Date, billingCycle: BillingCycle): Date {
    const result = new Date(date);
    if (billingCycle === BillingCycle.YEARLY) {
      result.setFullYear(result.getFullYear() + 1);
    } else {
      result.setMonth(result.getMonth() + 1);
    }
    return result;
  }

  /**
   * Called only from PaymentsService.verifyAndTransition, inside the same
   * transaction — and under the same row lock — that marks the Payment
   * row COMPLETED, so two concurrent callbacks for the same account
   * (whether the same payment or two different ones) can never both
   * apply here at once. Three outcomes, per Phase 4's payment-fixes
   * decisions:
   *  - renewal (same plan): extends from the current expiresAt if
   *    still in the future — paying early never shortens what was
   *    already paid for.
   *  - upgrade (pricier plan): takes effect immediately, a fresh
   *    period starting now — any remaining days on the old plan are
   *    not carried over (the checkout response warns about this before
   *    the frontend ever redirects to the gateway).
   *  - downgrade (cheaper plan): never taken away early. The current
   *    plan/expiresAt are left untouched; the cheaper plan is only
   *    recorded as pending and takes effect once the current period
   *    actually ends — see EntitlementService.getEffectivePlan.
   */
  async activateFromPayment(
    params: {
      accountId: string;
      planId: string;
      billingCycle: BillingCycle;
      paymentId: string;
      orderId: string;
    },
    manager: EntityManager,
  ): Promise<Subscription> {
    const subscriptionRepo = manager.getRepository(Subscription);
    const eventRepo = manager.getRepository(SubscriptionEvent);

    const subscription = await subscriptionRepo.findOne({
      where: { accountId: params.accountId },
      order: { createdAt: 'DESC' },
      lock: { mode: 'pessimistic_write' },
    });
    if (!subscription) {
      throw new NotFoundException(
        'No subscription found for this account — cannot activate payment',
      );
    }

    const previousPlanId = subscription.planId;
    const now = new Date();
    const changeType = await this.classifyPlanChange(
      previousPlanId,
      params.planId,
    );
    let scheduled = false;

    if (changeType === 'renewal') {
      const base =
        subscription.expiresAt.getTime() > now.getTime()
          ? subscription.expiresAt
          : now;
      subscription.billingCycle = params.billingCycle;
      subscription.status = SubscriptionStatus.ACTIVE;
      subscription.expiresAt = this.addBillingPeriod(base, params.billingCycle);
      subscription.pendingPlanId = null;
      subscription.pendingBillingCycle = null;
    } else if (changeType === 'upgrade') {
      subscription.planId = params.planId;
      subscription.billingCycle = params.billingCycle;
      subscription.status = SubscriptionStatus.ACTIVE;
      subscription.expiresAt = this.addBillingPeriod(now, params.billingCycle);
      subscription.pendingPlanId = null;
      subscription.pendingBillingCycle = null;
    } else {
      subscription.pendingPlanId = params.planId;
      subscription.pendingBillingCycle = params.billingCycle;
      scheduled = true;
    }

    const saved = await subscriptionRepo.save(subscription);

    await eventRepo.save(
      eventRepo.create({
        subscriptionId: saved.id,
        accountId: params.accountId,
        eventType: SubscriptionEventType.PLAN_CHANGED,
        fromPlanId: previousPlanId,
        toPlanId: params.planId,
        metadata: {
          paymentId: params.paymentId,
          orderId: params.orderId,
          changeType,
          scheduled,
        },
      }),
    );

    return saved;
  }

  /** Subscription ids past expiresAt, not already CANCELLED or EXPIRED — the ExpireSubscriptionsJob's candidate list. */
  async findExpirableSubscriptionIds(): Promise<string[]> {
    const rows = await this.subscriptionRepository
      .createQueryBuilder('sub')
      .select('sub.id', 'id')
      .where('sub.expiresAt < :now', { now: new Date() })
      .andWhere('sub.status NOT IN (:...statuses)', {
        statuses: [SubscriptionStatus.CANCELLED, SubscriptionStatus.EXPIRED],
      })
      .getRawMany<{ id: string }>();
    return rows.map((r) => r.id);
  }

  /**
   * Called only from ExpireSubscriptionsJob, once per candidate id from
   * findExpirableSubscriptionIds. Re-checks expiry under a row lock
   * (the id list above is read outside any lock, so something could
   * have changed it — e.g. a payment completing — in between) before
   * doing anything, so this is safe to call even on a slightly stale
   * id.
   *
   *  - A scheduled downgrade (pendingPlanId) is applied for real here —
   *    the exact same "start a new period from now" math
   *    activateFromPayment's upgrade branch uses, since the downgrade
   *    was already paid for; this is just the deferred activation of
   *    it once the previous (pricier) period actually runs out.
   *  - No pending downgrade: status flips to EXPIRED. planId/expiresAt
   *    are left as historical record — this has no effect on
   *    enforcement, which already keys off expiresAt (not status) via
   *    EntitlementService.getEffectivePlan's live fallback; it's purely
   *    so admin-facing reads (dashboard, account list) reflect reality
   *    without needing their own expiresAt math.
   */
  async processExpiredSubscription(
    subscriptionId: string,
  ): Promise<'expired' | 'downgraded' | 'skipped'> {
    return this.dataSource.transaction(async (manager) => {
      const subscriptionRepo = manager.getRepository(Subscription);
      const eventRepo = manager.getRepository(SubscriptionEvent);

      const subscription = await subscriptionRepo.findOne({
        where: { id: subscriptionId },
        lock: { mode: 'pessimistic_write' },
      });
      if (
        !subscription ||
        subscription.expiresAt.getTime() >= Date.now() ||
        subscription.status === SubscriptionStatus.CANCELLED ||
        subscription.status === SubscriptionStatus.EXPIRED
      ) {
        return 'skipped';
      }

      if (subscription.pendingPlanId) {
        const previousPlanId = subscription.planId;
        const newPlanId = subscription.pendingPlanId;
        const billingCycle =
          subscription.pendingBillingCycle ?? subscription.billingCycle;

        subscription.planId = newPlanId;
        subscription.billingCycle = billingCycle;
        subscription.status = SubscriptionStatus.ACTIVE;
        subscription.expiresAt = this.addBillingPeriod(
          new Date(),
          billingCycle,
        );
        subscription.pendingPlanId = null;
        subscription.pendingBillingCycle = null;
        const saved = await subscriptionRepo.save(subscription);

        await eventRepo.save(
          eventRepo.create({
            subscriptionId: saved.id,
            accountId: saved.accountId,
            eventType: SubscriptionEventType.PLAN_CHANGED,
            fromPlanId: previousPlanId,
            toPlanId: newPlanId,
            metadata: { reason: 'scheduled_downgrade_applied' },
          }),
        );

        // A purged account's subscription keeps its row (anonymized)
        // but accountId is nulled — nobody left to notify.
        if (saved.accountId) {
          const newPlan = await this.plansService.findById(newPlanId);
          await this.notificationsService.create({
            recipientId: saved.accountId,
            eventType: SubscriptionEventType.PLAN_CHANGED,
            title: 'Your plan has changed',
            body: `Your scheduled downgrade to the ${newPlan.name} plan has taken effect.`,
          });
        }

        return 'downgraded';
      }

      subscription.status = SubscriptionStatus.EXPIRED;
      const saved = await subscriptionRepo.save(subscription);

      await eventRepo.save(
        eventRepo.create({
          subscriptionId: saved.id,
          accountId: saved.accountId,
          eventType: SubscriptionEventType.EXPIRED,
          fromPlanId: saved.planId,
          toPlanId: null,
        }),
      );

      if (saved.accountId) {
        await this.notificationsService.create({
          recipientId: saved.accountId,
          eventType: SubscriptionEventType.EXPIRED,
          title: 'Your plan has expired',
          body: "Your plan has expired and you're now limited to the Free plan until you renew or upgrade.",
        });
      }

      return 'expired';
    });
  }
}
