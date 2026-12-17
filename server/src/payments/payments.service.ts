import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import type { ConfigType } from '@nestjs/config';
import { randomUUID } from 'crypto';
import { Payment } from './entities/payment.entity';
import { PaymentGateway, PaymentStatus } from './enums';
import { CreateCheckoutDto } from './dto/create-checkout.dto';
import { EsewaGatewayService } from './gateways/esewa-gateway.service';
import { KhaltiGatewayService } from './gateways/khalti-gateway.service';
import { GatewayVerificationState } from './gateways/gateway-verification-state';
import { PlansService } from 'src/plans/plans.service';
import { SubscriptionService } from 'src/subscription/subscription.service';
import { SubscriptionEventType } from 'src/subscription/entities/subscription-event.entity';
import { NotificationsService } from 'src/notifications/notifications.service';
import { User } from 'src/auth/entities/auth.entity';
import { BillingCycle } from 'src/subscription/enums';
import paymentGatewaysConfig from 'src/config/payment-gateways.config';
import { PaymentHistoryQueryDto } from './dto/payment-history-query.dto';
import { PaymentHistoryEntryDto } from './dto/payment-history-entry.dto';
import {
  PaginatedResult,
  paginate,
} from 'src/common/pagination/paginated-result.interface';

const PENDING_EXPIRY_MS = 60 * 60 * 1000;

export interface CheckoutResult {
  paymentId: string;
  orderId: string;
  gateway: PaymentGateway;
  amount: number;
  currency: string;
  /** Shown to the user before they're redirected to the gateway — see activateFromPayment's upgrade/downgrade handling. */
  warning?: string;
  esewa?: { formUrl: string; fields: Record<string, string> };
  khalti?: { paymentUrl: string };
}

export interface CallbackOutcome {
  success: boolean;
  /** Short, non-sensitive code — safe to put in a redirect query string. */
  reason?: string;
}

// backend-gaps.md #33: GET /subscription/payments(/:id) view model — a
// receipt/history row, never the raw entity (rawVerificationResponse is
// never serialized, same rule AdminPaymentsService's own view follows).
// Not tracked as its own column today — a real failureReason detail
// only ever lives in rawVerificationResponse, which this view
// deliberately never exposes. Always null until a dedicated column
// exists.
function toHistoryEntry(payment: Payment): PaymentHistoryEntryDto {
  return {
    id: payment.id,
    orderId: payment.orderId,
    planId: payment.planId,
    planName: payment.plan?.name ?? '',
    billingCycle: payment.billingCycle,
    gateway: payment.gateway,
    amount: Number(payment.amount),
    status: payment.status,
    failureReason: null,
    createdAt: payment.createdAt,
    completedAt: payment.verifiedAt,
  };
}

@Injectable()
export class PaymentsService {
  constructor(
    @InjectRepository(Payment)
    private readonly paymentRepo: Repository<Payment>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectDataSource()
    private readonly dataSource: DataSource,
    private readonly plansService: PlansService,
    private readonly subscriptionService: SubscriptionService,
    private readonly esewaGateway: EsewaGatewayService,
    private readonly khaltiGateway: KhaltiGatewayService,
    private readonly notificationsService: NotificationsService,
    @Inject(paymentGatewaysConfig.KEY)
    private readonly config: ConfigType<typeof paymentGatewaysConfig>,
  ) {}

  private computeAmount(
    priceMonthly: number,
    priceYearly: number,
    billingCycle: BillingCycle,
  ): number {
    return billingCycle === BillingCycle.YEARLY ? priceYearly : priceMonthly;
  }

  private buildReturnUrl(gateway: PaymentGateway, orderId: string): string {
    const path =
      gateway === PaymentGateway.ESEWA
        ? '/payments/callback/esewa'
        : '/payments/callback/khalti';
    const url = new URL(path, this.config.apiBaseUrl);
    url.searchParams.set('orderId', orderId);
    return url.toString();
  }

  private warningFor(
    changeType: 'renewal' | 'upgrade' | 'downgrade',
    currentExpiresAt: Date,
  ): string | undefined {
    if (changeType === 'upgrade') {
      return 'Upgrading starts immediately: a new billing period begins right now, and any time remaining on your current plan is not carried over.';
    }
    if (changeType === 'downgrade') {
      return `This change takes effect at the end of your current billing period (${currentExpiresAt.toISOString().slice(0, 10)}) — you keep your current plan and its limits until then.`;
    }
    return undefined;
  }

  /**
   * Amount is always computed here, from the plans table — the DTO has
   * no amount field at all, so there's nothing for a client to tamper
   * with (and the global ValidationPipe's forbidNonWhitelisted rejects
   * any request body that tries to add one).
   */
  async checkout(
    accountId: string,
    dto: CreateCheckoutDto,
  ): Promise<CheckoutResult> {
    const plan = await this.plansService.findById(dto.planId);
    const amount = this.computeAmount(
      Number(plan.priceMonthly),
      Number(plan.priceYearly),
      dto.billingCycle,
    );

    const subscription =
      await this.subscriptionService.findByAccount(accountId);
    const changeType = await this.subscriptionService.classifyPlanChange(
      subscription.planId,
      dto.planId,
    );
    const warning = this.warningFor(changeType, subscription.expiresAt);

    const orderId = randomUUID();
    let payment = await this.paymentRepo.save(
      this.paymentRepo.create({
        accountId,
        subscriptionId: subscription.id,
        planId: plan.id,
        billingCycle: dto.billingCycle,
        gateway: dto.gateway,
        orderId,
        amount,
        currency: 'NPR',
        status: PaymentStatus.PENDING,
      }),
    );

    const returnUrl = this.buildReturnUrl(dto.gateway, orderId);

    if (dto.gateway === PaymentGateway.ESEWA) {
      const form = this.esewaGateway.buildCheckoutForm(payment, returnUrl);
      return {
        paymentId: payment.id,
        orderId,
        gateway: dto.gateway,
        amount,
        currency: 'NPR',
        warning,
        esewa: form,
      };
    }

    const user = await this.userRepo.findOneOrFail({
      where: { id: accountId },
    });
    const initiated = await this.khaltiGateway.initiate(
      payment,
      returnUrl,
      user.fullName,
    );
    payment.gatewayTxnId = initiated.pidx;
    payment = await this.paymentRepo.save(payment);

    return {
      paymentId: payment.id,
      orderId,
      gateway: dto.gateway,
      amount,
      currency: 'NPR',
      warning,
      khalti: { paymentUrl: initiated.paymentUrl },
    };
  }

  /** Lazily flips a stale PENDING row to EXPIRED for display purposes (admin list/detail). Never changes what verifyAndTransition is willing to resurrect — see fix #1's comment there. */
  async expireIfStale(payment: Payment): Promise<Payment> {
    if (
      payment.status === PaymentStatus.PENDING &&
      Date.now() - payment.createdAt.getTime() > PENDING_EXPIRY_MS
    ) {
      payment.status = PaymentStatus.EXPIRED;
      return this.paymentRepo.save(payment);
    }
    return payment;
  }

  async findByOrderId(orderId: string): Promise<Payment> {
    const payment = await this.paymentRepo.findOne({ where: { orderId } });
    if (!payment) {
      throw new NotFoundException('Payment not found');
    }
    return payment;
  }

  private async verifyWithGateway(payment: Payment): Promise<{
    state: GatewayVerificationState;
    raw: Record<string, unknown>;
    gatewayTxnId: string | null;
  }> {
    if (payment.gateway === PaymentGateway.ESEWA) {
      const result = await this.esewaGateway.verifyTransaction(payment);
      return result;
    }
    const result = await this.khaltiGateway.verifyTransaction(payment);
    return { ...result, gatewayTxnId: payment.gatewayTxnId };
  }

  /**
   * The single core of every gateway-truth check — the callback, the
   * owner-facing reconciliation endpoint, and the Phase 7 job all call
   * this, never anything else. Two guarantees:
   *  - Fix #1 (late callbacks): PENDING and EXPIRED are both always
   *    re-verified with the gateway. A gateway-confirmed completion is
   *    never discarded just because our own 1-hour local expiry fired
   *    first. COMPLETED/FAILED/REFUNDED are terminal and short-circuit
   *    without calling the gateway again.
   *  - Fix #2 (concurrency): the actual COMPLETED transition happens
   *    inside a transaction that takes a pessimistic row lock on the
   *    Payment (and, inside activateFromPayment, on the Subscription)
   *    — re-checking status under that lock before touching anything.
   *    Two overlapping calls for the same payment can only ever have
   *    one of them actually extend the subscription; the loser just
   *    observes the winner's result.
   */
  private async verifyAndTransition(
    initial: Payment,
  ): Promise<CallbackOutcome> {
    if (initial.status === PaymentStatus.COMPLETED) {
      return { success: true };
    }
    if (initial.status === PaymentStatus.FAILED) {
      return { success: false, reason: 'payment_failed' };
    }
    if (initial.status === PaymentStatus.REFUNDED) {
      return { success: false, reason: 'payment_refunded' };
    }

    const { state, raw, gatewayTxnId } = await this.verifyWithGateway(initial);

    const { success, transitioned, planId, reason } =
      await this.dataSource.transaction(async (manager) => {
        const paymentRepo = manager.getRepository(Payment);
        const locked = await paymentRepo.findOne({
          where: { id: initial.id },
          lock: { mode: 'pessimistic_write' },
        });
        if (!locked) {
          throw new NotFoundException('Payment not found');
        }

        if (locked.status === PaymentStatus.COMPLETED) {
          return {
            success: true,
            transitioned: false,
            planId: locked.planId,
            reason: undefined,
          };
        }
        if (locked.status === PaymentStatus.FAILED) {
          return {
            success: false,
            transitioned: false,
            planId: locked.planId,
            reason: 'payment_failed',
          };
        }
        if (locked.status === PaymentStatus.REFUNDED) {
          return {
            success: false,
            transitioned: false,
            planId: locked.planId,
            reason: 'payment_refunded',
          };
        }

        // locked.status is PENDING or EXPIRED here.
        if (state === 'pending') {
          // Not resolved on the gateway's side yet — leave status
          // untouched so a later callback/reconcile can re-check,
          // rather than terminally marking it FAILED on one
          // inconclusive check.
          return {
            success: false,
            transitioned: false,
            planId: locked.planId,
            reason: 'still_pending',
          };
        }

        if (state === 'failed') {
          locked.status = PaymentStatus.FAILED;
          locked.rawVerificationResponse = raw;
          await paymentRepo.save(locked);
          return {
            success: false,
            transitioned: false,
            planId: locked.planId,
            reason: 'not_verified',
          };
        }

        // state === 'completed'
        locked.status = PaymentStatus.COMPLETED;
        locked.verifiedAt = new Date();
        locked.rawVerificationResponse = raw;
        locked.gatewayTxnId = gatewayTxnId;
        await paymentRepo.save(locked);

        // A null accountId here means the owning account was purged
        // while this payment was still pending/expired — the money is
        // still recorded (locked.status is already COMPLETED above),
        // but there is no account left to activate a subscription for.
        if (locked.accountId) {
          await this.subscriptionService.activateFromPayment(
            {
              accountId: locked.accountId,
              planId: locked.planId,
              billingCycle: locked.billingCycle,
              paymentId: locked.id,
              orderId: locked.orderId,
            },
            manager,
          );
        }

        return {
          success: true,
          transitioned: true,
          planId: locked.planId,
          reason: undefined,
        };
      });

    if (transitioned && success && initial.accountId) {
      const plan = await this.plansService.findById(planId);
      await this.notificationsService.create({
        recipientId: initial.accountId,
        eventType: SubscriptionEventType.PLAN_CHANGED,
        title: 'Payment received',
        body: `Your payment for the ${plan.name} plan was received and your subscription has been updated.`,
      });
    }

    return success ? { success: true } : { success: false, reason };
  }

  /**
   * The only entry point reachable from a gateway redirect. Takes
   * nothing from the inbound request except orderId — our own id, used
   * purely to look the payment up. Every other fact comes from
   * verifyAndTransition calling the gateway's own server-side
   * verification API, never from query params the browser carried.
   */
  async handleCallback(
    gateway: PaymentGateway,
    orderId: string,
  ): Promise<CallbackOutcome> {
    const payment = await this.findByOrderId(orderId);
    if (payment.gateway !== gateway) {
      throw new BadRequestException('Gateway mismatch for this order');
    }
    return this.verifyAndTransition(payment);
  }

  /** POST /subscription/payments/:id/check-status — owner-only manual reconciliation. */
  async checkStatus(
    accountId: string,
    paymentId: string,
  ): Promise<{ status: PaymentStatus; success: boolean }> {
    const payment = await this.paymentRepo.findOne({
      where: { id: paymentId },
    });
    if (!payment || payment.accountId !== accountId) {
      throw new NotFoundException('Payment not found');
    }

    if (
      payment.status !== PaymentStatus.PENDING &&
      payment.status !== PaymentStatus.EXPIRED
    ) {
      return {
        status: payment.status,
        success: payment.status === PaymentStatus.COMPLETED,
      };
    }

    const outcome = await this.verifyAndTransition(payment);
    const refreshed = await this.paymentRepo.findOneOrFail({
      where: { id: paymentId },
    });
    return { status: refreshed.status, success: outcome.success };
  }

  /** backend-gaps.md #33: GET /subscription/payments — paginated, own account only. */
  async findHistoryForAccount(
    accountId: string,
    query: PaymentHistoryQueryDto,
  ): Promise<PaginatedResult<PaymentHistoryEntryDto>> {
    const { page, limit } = query;
    const [rows, total] = await this.paymentRepo.findAndCount({
      where: { accountId },
      relations: { plan: true },
      order: { createdAt: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });
    const data = await Promise.all(
      rows.map(async (row) => toHistoryEntry(await this.expireIfStale(row))),
    );
    return paginate(data, total, page, limit);
  }

  /** backend-gaps.md #33: GET /subscription/payments/:id — own account only. */
  async findHistoryEntryForAccount(
    accountId: string,
    paymentId: string,
  ): Promise<PaymentHistoryEntryDto> {
    const payment = await this.paymentRepo.findOne({
      where: { id: paymentId, accountId },
      relations: { plan: true },
    });
    if (!payment) {
      throw new NotFoundException('Payment not found');
    }
    return toHistoryEntry(await this.expireIfStale(payment));
  }

  /**
   * Called by the Phase 7 ReconcilePendingPaymentsJob (every 15 min).
   * Re-checks every payment still sitting in PENDING or EXPIRED,
   * created within the last 48h, against its gateway — anything older
   * is treated as genuinely abandoned and left alone (the owner can
   * still reconcile it by hand indefinitely via check-status). Reuses
   * the exact same verifyAndTransition core every other path uses, so
   * the no-network-call-while-locked and late-callback guarantees
   * apply here too.
   */
  async reconcilePendingPayments(renew?: () => Promise<void>): Promise<{
    checked: number;
    completed: number;
    stillUnresolved: number;
  }> {
    const cutoff = new Date(Date.now() - 48 * 60 * 60 * 1000);
    const pending = await this.paymentRepo
      .createQueryBuilder('payment')
      .where('payment.status IN (:...statuses)', {
        statuses: [PaymentStatus.PENDING, PaymentStatus.EXPIRED],
      })
      .andWhere('payment.createdAt >= :cutoff', { cutoff })
      .getMany();

    let completed = 0;
    let stillUnresolved = 0;
    for (const payment of pending) {
      // Renew between payments, not just once up front — each
      // iteration makes its own gateway round trip (up to
      // GATEWAY_HTTP_TIMEOUT_MS), so a large batch must never let the
      // lease expire mid-run.
      await renew?.();
      try {
        const outcome = await this.verifyAndTransition(payment);
        if (outcome.success) {
          completed++;
        } else {
          stillUnresolved++;
        }
      } catch {
        // One payment's gateway call timing out/erroring (see
        // GATEWAY_HTTP_TIMEOUT_MS) must never abort the whole batch —
        // it's just still unresolved, picked up again next run.
        stillUnresolved++;
      }
    }

    return { checked: pending.length, completed, stillUnresolved };
  }
}
