import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Subscription } from 'src/subscription/entities/subscription.entity';
import {
  SubscriptionEvent,
  SubscriptionEventType,
} from 'src/subscription/entities/subscription-event.entity';
import { Payment } from 'src/payments/entities/payment.entity';
import { Plan } from 'src/plans/entities/plan.entity';
import { SubscriptionStatus } from 'src/subscription/enums';
import { PlansService } from 'src/plans/plans.service';
import { AdminSubscriptionQueryDto } from './dto/admin-subscription-query.dto';
import { OverrideSubscriptionDto } from './dto/override-subscription.dto';
import {
  PaginatedResult,
  paginate,
} from 'src/common/pagination/paginated-result.interface';

@Injectable()
export class AdminSubscriptionsService {
  constructor(
    @InjectRepository(Subscription)
    private readonly subscriptionRepo: Repository<Subscription>,
    @InjectRepository(SubscriptionEvent)
    private readonly eventRepo: Repository<SubscriptionEvent>,
    @InjectRepository(Payment)
    private readonly paymentRepo: Repository<Payment>,
    private readonly plansService: PlansService,
  ) {}

  async findAll(
    query: AdminSubscriptionQueryDto,
  ): Promise<PaginatedResult<Record<string, unknown>>> {
    const { page, limit, plan, status, expiringWithinDays } = query;
    const qb = this.subscriptionRepo
      .createQueryBuilder('sub')
      .innerJoinAndSelect('sub.plan', 'plan');

    if (plan) {
      qb.andWhere('plan.type = :plan', { plan });
    }
    if (status) {
      qb.andWhere('sub.status = :status', { status });
    }
    if (expiringWithinDays !== undefined) {
      qb.andWhere('sub.expiresAt <= :cutoff', {
        cutoff: new Date(Date.now() + expiringWithinDays * 24 * 60 * 60 * 1000),
      }).andWhere('sub.expiresAt > :now', { now: new Date() });
    }

    qb.orderBy('sub.expiresAt', 'ASC')
      .skip((page - 1) * limit)
      .take(limit);

    const [rows, total] = await qb.getManyAndCount();
    const data = rows.map((s) => ({
      id: s.id,
      accountId: s.accountId,
      plan: { id: s.plan.id, type: s.plan.type, name: s.plan.name },
      status: s.status,
      billingCycle: s.billingCycle,
      startsAt: s.startsAt,
      expiresAt: s.expiresAt,
      pendingPlanId: s.pendingPlanId,
    }));
    return paginate(data, total, page, limit);
  }

  async findOne(id: string) {
    const subscription = await this.subscriptionRepo.findOne({
      where: { id },
      relations: { plan: true },
    });
    if (!subscription) {
      throw new NotFoundException('Subscription not found');
    }

    const events = await this.eventRepo.find({
      where: { subscriptionId: id },
      order: { createdAt: 'DESC' },
      take: 50,
    });

    // rawVerificationResponse never included — same sanitization as
    // AdminPaymentsService's own view.
    const payments = await this.paymentRepo.find({
      where: { subscriptionId: id },
      order: { createdAt: 'DESC' },
      take: 50,
    });

    return {
      id: subscription.id,
      accountId: subscription.accountId,
      plan: {
        id: subscription.plan.id,
        type: subscription.plan.type,
        name: subscription.plan.name,
      },
      status: subscription.status,
      billingCycle: subscription.billingCycle,
      startsAt: subscription.startsAt,
      expiresAt: subscription.expiresAt,
      pendingPlanId: subscription.pendingPlanId,
      pendingBillingCycle: subscription.pendingBillingCycle,
      events,
      payments: payments.map((p) => ({
        id: p.id,
        gateway: p.gateway,
        orderId: p.orderId,
        amount: Number(p.amount),
        currency: p.currency,
        status: p.status,
        createdAt: p.createdAt,
        verifiedAt: p.verifiedAt,
      })),
    };
  }

  async override(
    id: string,
    adminId: string,
    dto: OverrideSubscriptionDto,
  ): Promise<Subscription> {
    const subscription = await this.subscriptionRepo.findOne({
      where: { id },
    });
    if (!subscription) {
      throw new NotFoundException('Subscription not found');
    }

    const previousPlanId = subscription.planId;
    let newPlan: Plan | undefined;
    if (dto.planId) {
      newPlan = await this.plansService.findById(dto.planId);
      // Safe: `subscription` is fetched directly above with no
      // `relations` option, unlike this class's separate findOne()
      // (which does load `plan` — that's what the lint rule is
      // seeing and flagging across the whole class).
      // eslint-disable-next-line local/no-stale-relation-fk
      subscription.planId = newPlan.id;
    }
    if (dto.expiresAt) {
      subscription.expiresAt = new Date(dto.expiresAt);
    }
    subscription.status = SubscriptionStatus.ACTIVE;
    // An explicit admin override always wins over any scheduled
    // downgrade — otherwise the override could be silently undone the
    // next time the (now stale) pending plan's period "ends".
    subscription.pendingPlanId = null;
    subscription.pendingBillingCycle = null;

    const saved = await this.subscriptionRepo.save(subscription);

    await this.eventRepo.save(
      this.eventRepo.create({
        subscriptionId: saved.id,
        accountId: saved.accountId,
        eventType: SubscriptionEventType.PLAN_CHANGED,
        fromPlanId: previousPlanId,
        toPlanId: saved.planId,
        metadata: { reason: dto.reason, adminId, override: true },
      }),
    );

    return saved;
  }

  async extendTrial(
    id: string,
    adminId: string,
    days: number,
    reason: string,
  ): Promise<Subscription> {
    const subscription = await this.subscriptionRepo.findOne({
      where: { id },
    });
    if (!subscription) {
      throw new NotFoundException('Subscription not found');
    }
    if (subscription.status !== SubscriptionStatus.TRIAL) {
      throw new BadRequestException(
        'Only a TRIAL subscription can have its trial extended',
      );
    }

    const base =
      subscription.expiresAt.getTime() > Date.now()
        ? subscription.expiresAt
        : new Date();
    subscription.expiresAt = new Date(
      base.getTime() + days * 24 * 60 * 60 * 1000,
    );

    const saved = await this.subscriptionRepo.save(subscription);

    await this.eventRepo.save(
      this.eventRepo.create({
        subscriptionId: saved.id,
        accountId: saved.accountId,
        eventType: SubscriptionEventType.PLAN_CHANGED,
        toPlanId: saved.planId,
        metadata: { reason, adminId, extendedTrialDays: days },
      }),
    );

    return saved;
  }

  async cancel(
    id: string,
    adminId: string,
    reason: string,
  ): Promise<Subscription> {
    const subscription = await this.subscriptionRepo.findOne({
      where: { id },
    });
    if (!subscription) {
      throw new NotFoundException('Subscription not found');
    }
    if (subscription.status === SubscriptionStatus.CANCELLED) {
      throw new BadRequestException('Subscription already cancelled');
    }

    subscription.status = SubscriptionStatus.CANCELLED;
    const saved = await this.subscriptionRepo.save(subscription);

    await this.eventRepo.save(
      this.eventRepo.create({
        subscriptionId: saved.id,
        accountId: saved.accountId,
        eventType: SubscriptionEventType.CANCELLED,
        metadata: { reason, adminId },
      }),
    );

    return saved;
  }
}
