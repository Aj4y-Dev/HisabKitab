import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { Payment } from 'src/payments/entities/payment.entity';
import { PaymentStatus } from 'src/payments/enums';
import { PaymentsService } from 'src/payments/payments.service';
import { SubscriptionService } from 'src/subscription/subscription.service';
import { AdminPaymentQueryDto } from './dto/admin-payment-query.dto';
import {
  PaginatedResult,
  paginate,
} from 'src/common/pagination/paginated-result.interface';

// rawVerificationResponse is never included — see Payment entity's own
// comment on that column. Every response this service returns is built
// from this shape, never the raw entity.
export interface AdminPaymentView {
  id: string;
  // null once the owning account has been purged — the payment itself
  // is kept (anonymized) for accounting, see the purge job.
  accountId: string | null;
  subscriptionId: string;
  planId: string;
  billingCycle: string;
  gateway: string;
  orderId: string;
  gatewayTxnId: string | null;
  amount: number;
  currency: string;
  status: PaymentStatus;
  refundReason: string | null;
  refundedAt: Date | null;
  createdAt: Date;
  verifiedAt: Date | null;
}

function toView(payment: Payment): AdminPaymentView {
  return {
    id: payment.id,
    accountId: payment.accountId,
    subscriptionId: payment.subscriptionId,
    planId: payment.planId,
    billingCycle: payment.billingCycle,
    gateway: payment.gateway,
    orderId: payment.orderId,
    gatewayTxnId: payment.gatewayTxnId,
    amount: Number(payment.amount),
    currency: payment.currency,
    status: payment.status,
    refundReason: payment.refundReason,
    refundedAt: payment.refundedAt,
    createdAt: payment.createdAt,
    verifiedAt: payment.verifiedAt,
  };
}

@Injectable()
export class AdminPaymentsService {
  constructor(
    @InjectRepository(Payment)
    private readonly paymentRepo: Repository<Payment>,
    @InjectDataSource()
    private readonly dataSource: DataSource,
    private readonly paymentsService: PaymentsService,
    private readonly subscriptionService: SubscriptionService,
  ) {}

  async findAll(
    query: AdminPaymentQueryDto,
  ): Promise<PaginatedResult<AdminPaymentView>> {
    const { page, limit, status, gateway, accountId, search, from, to } = query;
    const qb = this.paymentRepo.createQueryBuilder('payment');

    if (status) {
      qb.andWhere('payment.status = :status', { status });
    }
    if (gateway) {
      qb.andWhere('payment.gateway = :gateway', { gateway });
    }
    if (accountId) {
      qb.andWhere('payment.account_id = :accountId', { accountId });
    }
    if (search) {
      qb.andWhere(
        '(payment.order_id ILIKE :search OR payment.gateway_txn_id ILIKE :search)',
        { search: `%${search}%` },
      );
    }
    if (from) {
      qb.andWhere('payment.created_at >= :from', { from });
    }
    if (to) {
      qb.andWhere('payment.created_at <= :to', { to });
    }

    qb.orderBy('payment.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [rows, total] = await qb.getManyAndCount();
    const data = await Promise.all(
      rows.map(async (row) =>
        toView(await this.paymentsService.expireIfStale(row)),
      ),
    );
    return paginate(data, total, page, limit);
  }

  async findOne(id: string): Promise<AdminPaymentView> {
    const payment = await this.paymentRepo.findOne({ where: { id } });
    if (!payment) {
      throw new NotFoundException('Payment not found');
    }
    return toView(await this.paymentsService.expireIfStale(payment));
  }

  /**
   * Marks the payment REFUNDED and — unless keepAccess:true — ends the
   * linked subscription's current period right now, falling it back to
   * Free immediately (see SubscriptionService.endPeriodForRefund). Both
   * writes happen under one row lock in one transaction, same
   * atomicity guarantee as PaymentsService.verifyAndTransition.
   *
   * This only updates OUR records. The actual money refund happens
   * manually in the gateway's merchant dashboard — see
   * docs/payments-manual-test.md.
   */
  async markRefunded(
    id: string,
    reason: string,
    keepAccess: boolean,
  ): Promise<AdminPaymentView> {
    const existing = await this.paymentRepo.findOne({ where: { id } });
    if (!existing) {
      throw new NotFoundException('Payment not found');
    }
    if (existing.status !== PaymentStatus.COMPLETED) {
      throw new BadRequestException(
        `Only a COMPLETED payment can be refunded (current status: ${existing.status})`,
      );
    }

    const saved = await this.dataSource.transaction(async (manager) => {
      const paymentRepo = manager.getRepository(Payment);
      const locked = await paymentRepo.findOne({
        where: { id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!locked || locked.status !== PaymentStatus.COMPLETED) {
        throw new BadRequestException(
          `Only a COMPLETED payment can be refunded (current status: ${locked?.status ?? 'not found'})`,
        );
      }

      locked.status = PaymentStatus.REFUNDED;
      locked.refundReason = reason;
      locked.refundedAt = new Date();
      const savedPayment = await paymentRepo.save(locked);

      // If the owning account has since been purged there is no live
      // subscription access left to end — skip rather than look up a
      // subscription by a null accountId.
      if (!keepAccess && locked.accountId) {
        await this.subscriptionService.endPeriodForRefund(
          locked.accountId,
          reason,
          manager,
        );
      }

      return savedPayment;
    });

    return toView(saved);
  }
}
