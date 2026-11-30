import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { Subscription } from './entities/subscription.entity';
import {
  SubscriptionEvent,
  SubscriptionEventType,
} from './entities/subscription-event.entity';
import { BillingCycle, SubscriptionStatus } from './enums';
import { CreateSubscriptionDto } from './dto/create-subscription.dto';
import { UpdateSubscriptionDto } from './dto/update-subscription.dto';
import { PlansService } from 'src/plans/plans.service';
import { PlanType } from './enums';

@Injectable()
export class SubscriptionService {
  constructor(
    @InjectRepository(Subscription)
    private readonly subscriptionRepository: Repository<Subscription>,
    @InjectRepository(SubscriptionEvent)
    private readonly eventRepository: Repository<SubscriptionEvent>,
    private readonly plansService: PlansService,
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
      subscription.planId = plan.id;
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
   * Called only from PaymentsService.handleCallback, inside the same
   * transaction that marks the Payment row COMPLETED — never reachable
   * from any client-facing endpoint. Renewal math: if the account's
   * current expiresAt is still in the future, the new period starts
   * from THAT date (extends it), not from now — paying early never
   * shortens what was already paid for. Only once expiresAt has already
   * passed does the new period start from now.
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
    });
    if (!subscription) {
      throw new NotFoundException(
        'No subscription found for this account — cannot activate payment',
      );
    }

    const previousPlanId = subscription.planId;
    const now = new Date();
    const base =
      subscription.expiresAt.getTime() > now.getTime()
        ? subscription.expiresAt
        : now;

    const newExpiresAt = new Date(base);
    if (params.billingCycle === BillingCycle.YEARLY) {
      newExpiresAt.setFullYear(newExpiresAt.getFullYear() + 1);
    } else {
      newExpiresAt.setMonth(newExpiresAt.getMonth() + 1);
    }

    subscription.planId = params.planId;
    subscription.billingCycle = params.billingCycle;
    subscription.status = SubscriptionStatus.ACTIVE;
    subscription.expiresAt = newExpiresAt;

    const saved = await subscriptionRepo.save(subscription);

    await eventRepo.save(
      eventRepo.create({
        subscriptionId: saved.id,
        accountId: params.accountId,
        eventType: SubscriptionEventType.PLAN_CHANGED,
        fromPlanId: previousPlanId,
        toPlanId: params.planId,
        metadata: { paymentId: params.paymentId, orderId: params.orderId },
      }),
    );

    return saved;
  }
}
