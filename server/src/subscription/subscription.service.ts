import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { Subscription } from './entities/subscription.entity';
import { PlanType, BillingCycle, SubscriptionStatus } from './enums';
import { CreateSubscriptionDto } from './dto/create-subscription.dto';
import { UpdateSubscriptionDto } from './dto/update-subscription.dto';

@Injectable()
export class SubscriptionService {
  constructor(
    @InjectRepository(Subscription)
    private readonly subscriptionRepository: Repository<Subscription>,
  ) {}

  async createInitialSubscription(
    accountId: string,
    manager?: EntityManager,
  ): Promise<Subscription> {
    const repo = manager
      ? manager.getRepository(Subscription)
      : this.subscriptionRepository;

    const now = new Date();
    const trialEnd = new Date(now);
    trialEnd.setDate(trialEnd.getDate() + 14);

    const subscription = repo.create({
      accountId,
      planType: PlanType.FREE,
      billingCycle: BillingCycle.MONTHLY,
      status: SubscriptionStatus.TRIAL,
      startsAt: now,
      expiresAt: trialEnd,
    });

    return repo.save(subscription);
  }

  async findByAccount(accountId: string): Promise<Subscription> {
    const subscription = await this.subscriptionRepository.findOne({
      where: { accountId },
      order: { createdAt: 'DESC' },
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
    // needs a live-DB duplicate check and migration tooling that doesn't
    // exist in this project yet; see audit remediation Phase 2 notes).
    const existing = await this.subscriptionRepository.findOne({
      where: { accountId },
    });
    if (existing) {
      throw new ConflictException('Account already has a subscription');
    }

    const subscription = this.subscriptionRepository.create({
      accountId,
      planType,
      billingCycle,
      startsAt,
      expiresAt,
    });

    return this.subscriptionRepository.save(subscription);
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

    if (planType) subscription.planType = planType;
    if (billingCycle) subscription.billingCycle = billingCycle;
    if (startsAt) subscription.startsAt = new Date(startsAt);
    if (expiresAt) subscription.expiresAt = new Date(expiresAt);

    subscription.status = SubscriptionStatus.ACTIVE;

    return this.subscriptionRepository.save(subscription);
  }

  async cancel(accountId: string): Promise<Subscription> {
    const subscription = await this.findByAccount(accountId);

    if (subscription.status === SubscriptionStatus.CANCELLED) {
      throw new BadRequestException('Subscription already cancelled');
    }

    subscription.status = SubscriptionStatus.CANCELLED;

    return this.subscriptionRepository.save(subscription);
  }
}
